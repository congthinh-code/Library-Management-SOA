import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { type EntityManager, In } from 'typeorm';
import { RESERVATION_POLICY_CONFIG } from '../../common/constants/circulation.constants.js';
import { ReservationStatus } from '../../common/enums/circulation.enum.js';
import { CatalogClientService } from '../../integration/catalog-client.service.js';
import { Reservation } from './entities/reservation.entity.js';

/** Ghi chú đánh dấu yêu cầu đăng ký mượn sách đang có trên kệ. Giao diện cũng dựa vào chuỗi này. */
export const BORROW_REQUEST_NOTE = 'Đăng ký mượn trực tuyến';

export function isBorrowRequest(reservation: Pick<Reservation, 'notes'>): boolean {
  return reservation.notes?.startsWith(BORROW_REQUEST_NOTE) ?? false;
}

export function pickupDeadline(from = new Date()): Date {
  return new Date(
    from.getTime() + RESERVATION_POLICY_CONFIG.HOLD_DURATION_HOURS * 60 * 60 * 1000,
  );
}

/**
 * Hàng đợi của từng đầu sách, xếp theo thứ tự đăng ký:
 * - Đặt trước: chờ sách được trả, rồi được giữ một bản sao cụ thể (READY_FOR_PICKUP).
 * - Đăng ký mượn: có phần trong các bản đang ở trên kệ, không gắn với bản sao cụ thể.
 *
 * Mọi hàm nhận `manager` phải được gọi trong transaction đã khóa đầu sách bằng lockBooks.
 */
@Injectable()
export class ReservationQueueService {
  private readonly logger = new Logger(ReservationQueueService.name);

  constructor(private readonly catalogClient: CatalogClientService) {}

  findPending(manager: EntityManager, bookId: string): Promise<Reservation[]> {
    return manager.find(Reservation, {
      where: { bookId: String(bookId), status: ReservationStatus.PENDING },
      order: { id: 'ASC' },
    });
  }

  /**
   * Chuyển một bản sao vừa trống cho người đặt trước đầu tiên.
   * Trả về null khi không có ai chờ, khi đó bản sao nằm trên kệ.
   * Nơi gọi chịu trách nhiệm đổi trạng thái bản sao trên Catalog.
   */
  async holdForNext(
    manager: EntityManager,
    bookId: string,
    bookCopyId: string,
    authHeader?: string,
  ): Promise<Reservation | null> {
    const pending = await this.findPending(manager, bookId);
    const next = pending.find((item) => !isBorrowRequest(item));
    if (!next) return null;

    // Người đăng ký mượn trước đó phải còn đủ bản trên kệ thì mới giữ bản này cho người sau.
    const borrowRequestsAhead = pending.indexOf(next);
    if (borrowRequestsAhead > 0) {
      const shelf = await this.catalogClient.getAvailableCopyIds(bookId, authHeader);
      const others = shelf.filter((id) => id !== String(bookCopyId));
      if (others.length < borrowRequestsAhead) return null;
    }
    return this.hold(manager, next, bookCopyId);
  }

  /** Nhả bản sao đang giữ: chuyển cho người kế tiếp hoặc trả về kệ. */
  async releaseCopy(
    manager: EntityManager,
    bookId: string,
    bookCopyId: string,
    authHeader?: string,
  ): Promise<Reservation | null> {
    const copy = await this.catalogClient.getCopyById(String(bookCopyId), authHeader);
    const status = String(copy.status).toUpperCase();
    if (status !== 'RESERVED' && status !== 'AVAILABLE') {
      // Thủ thư đã đổi sang hư hỏng, mất... thì giữ nguyên.
      this.logger.warn(`Bản sao ${bookCopyId} đang ở trạng thái ${status}, không đưa về kệ.`);
      return null;
    }

    const next = await this.holdForNext(manager, bookId, bookCopyId, authHeader);
    const target = next ? 'RESERVED' : 'AVAILABLE';
    if (status !== target) {
      await this.catalogClient.updateCopyStatus(String(bookCopyId), target, authHeader);
    }
    return next;
  }

  /** Giữ các bản đang trên kệ cho người đặt trước còn chờ. Trả về số bản đã giữ. */
  async holdShelfCopies(manager: EntityManager, bookId: string): Promise<string[]> {
    const pending = await this.findPending(manager, bookId);
    if (!pending.some((item) => !isBorrowRequest(item))) return [];

    const shelf = await this.catalogClient.getAvailableCopyIds(bookId);
    const held: string[] = [];
    let borrowRequestsAhead = 0;
    for (const item of pending) {
      if (isBorrowRequest(item)) {
        borrowRequestsAhead++;
        continue;
      }
      if (shelf.length - held.length <= borrowRequestsAhead) break;
      const copyId = shelf[held.length];
      await this.hold(manager, item, copyId);
      held.push(copyId);
    }
    return held;
  }

  /**
   * Chặn lấy sách trên kệ khi số bản còn lại không đủ cho những người đăng ký trước.
   * `ownReservationId`: yêu cầu đang được giao; bỏ trống khi mượn tại quầy.
   */
  async assertMayTakeFromShelf(
    manager: EntityManager,
    bookId: string,
    bookCopyIds: string[],
    ownReservationId?: string,
    authHeader?: string,
  ): Promise<void> {
    const shelf = await this.catalogClient.getAvailableCopyIds(bookId, authHeader);
    if (bookCopyIds.some((id) => !shelf.includes(String(id)))) {
      throw new ConflictException('Bản sao không còn sẵn sàng giao. Vui lòng làm mới.');
    }

    const pending = await this.findPending(manager, bookId);
    const ownIndex = pending.findIndex((item) => String(item.id) === String(ownReservationId));
    const ahead = ownIndex >= 0 ? ownIndex : pending.length;
    if (shelf.length - bookCopyIds.length < ahead) {
      throw new ConflictException(
        `Đầu sách này còn ${shelf.length} bản trên kệ nhưng có ${ahead} độc giả đăng ký trước (sớm nhất: ${pending[0].reservationCode}). Hãy giao sách theo thứ tự.`,
      );
    }
  }

  /** Số độc giả khác đang chờ mà sách trên kệ không đủ cho họ. Bản đã giữ riêng không tính. */
  async countWaitingWithoutCopy(
    manager: EntityManager,
    bookId: string,
    exceptReaderId: number,
    authHeader?: string,
  ): Promise<number> {
    const waiting = (await this.findPending(manager, bookId)).filter(
      (item) => Number(item.readerId) !== Number(exceptReaderId),
    ).length;
    if (waiting === 0) return 0;
    const shelf = await this.catalogClient.getAvailableCopyIds(bookId, authHeader);
    return Math.max(0, waiting - shelf.length);
  }

  findActiveOfReader(
    manager: EntityManager,
    readerId: number,
    bookIds: string[],
  ): Promise<Reservation | null> {
    return manager.findOne(Reservation, {
      where: {
        readerId,
        bookId: In(bookIds),
        status: In([ReservationStatus.PENDING, ReservationStatus.READY_FOR_PICKUP]),
      },
    });
  }

  private hold(
    manager: EntityManager,
    reservation: Reservation,
    bookCopyId: string,
  ): Promise<Reservation> {
    reservation.status = ReservationStatus.READY_FOR_PICKUP;
    reservation.bookCopyId = String(bookCopyId);
    reservation.expiresAt = pickupDeadline();
    return manager.save(Reservation, reservation);
  }
}
