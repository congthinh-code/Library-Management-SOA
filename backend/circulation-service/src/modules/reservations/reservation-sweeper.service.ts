import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, In, IsNull, LessThanOrEqual, Like } from 'typeorm';
import { lockBooks } from '../../common/database/reader-lock.js';
import { ReservationStatus } from '../../common/enums/circulation.enum.js';
import { CatalogClientService } from '../../integration/catalog-client.service.js';
import { Reservation } from './entities/reservation.entity.js';
import {
  BORROW_REQUEST_NOTE,
  isBorrowRequest,
  pickupDeadline,
  ReservationQueueService,
} from './reservation-queue.service.js';

/**
 * Chạy mỗi phút: kết thúc yêu cầu quá hạn nhận sách, rồi giữ bản trên kệ cho người còn chờ.
 * Việc này không có token người dùng. Khi Catalog bắt đầu đòi đăng nhập ở PATCH /copies/:id/status,
 * phải cấp cho Circulation một danh tính nội bộ.
 */
@Injectable()
export class ReservationSweeperService {
  private readonly logger = new Logger(ReservationSweeperService.name);
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly queue: ReservationQueueService,
    private readonly catalogClient: CatalogClientService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async sweep(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.startMissingDeadlines();
      await this.expireOverdue();
      await this.holdShelfCopies();
    } catch (error) {
      this.logger.error(`Lỗi xử lý hàng đợi đặt trước: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /** Đăng ký mượn tạo trước khi có hạn nhận: cho đủ thời hạn kể từ bây giờ. */
  private async startMissingDeadlines(): Promise<void> {
    await this.dataSource.manager.update(
      Reservation,
      {
        status: ReservationStatus.PENDING,
        expiresAt: IsNull(),
        notes: Like(`${BORROW_REQUEST_NOTE}%`),
      },
      { expiresAt: pickupDeadline() },
    );
  }

  private async expireOverdue(): Promise<void> {
    const overdue = await this.dataSource.manager.find(Reservation, {
      where: {
        status: In([ReservationStatus.PENDING, ReservationStatus.READY_FOR_PICKUP]),
        expiresAt: LessThanOrEqual(new Date()),
      },
      select: { id: true, bookId: true },
      order: { id: 'ASC' },
    });

    for (const { id, bookId } of overdue) {
      await this.attempt(`kết thúc yêu cầu ${id}`, () =>
        this.dataSource.transaction(async (manager) => {
          await lockBooks(manager, [bookId]);
          const reservation = await manager.findOneByOrFail(Reservation, { id });
          const active = [ReservationStatus.PENDING, ReservationStatus.READY_FOR_PICKUP];
          if (
            !active.includes(reservation.status) ||
            !reservation.expiresAt ||
            reservation.expiresAt > new Date()
          ) {
            return;
          }

          const copyId = reservation.bookCopyId;
          reservation.status = ReservationStatus.EXPIRED;
          reservation.bookCopyId = null;
          await manager.save(Reservation, reservation);
          if (copyId) await this.queue.releaseCopy(manager, bookId, copyId);
        }),
      );
    }
  }

  private async holdShelfCopies(): Promise<void> {
    const pending = await this.dataSource.manager.find(Reservation, {
      where: { status: ReservationStatus.PENDING },
      select: { id: true, bookId: true, notes: true },
    });
    const bookIds = new Set(
      pending.filter((item) => !isBorrowRequest(item)).map((item) => String(item.bookId)),
    );

    for (const bookId of bookIds) {
      await this.attempt(`giữ sách cho đầu sách ${bookId}`, async () => {
        const marked: string[] = [];
        try {
          await this.dataSource.transaction(async (manager) => {
            await lockBooks(manager, [bookId]);
            for (const copyId of await this.queue.holdShelfCopies(manager, bookId)) {
              await this.catalogClient.updateCopyStatus(copyId, 'RESERVED');
              marked.push(copyId);
            }
          });
        } catch (error) {
          for (const copyId of marked) {
            await this.catalogClient.updateCopyStatus(copyId, 'AVAILABLE');
          }
          throw error;
        }
      });
    }
  }

  // Một đầu sách lỗi không được chặn các đầu sách khác. Lần quét sau sẽ thử lại.
  private async attempt(label: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.logger.error(`Không thể ${label}: ${(error as Error).message}`);
    }
  }
}
