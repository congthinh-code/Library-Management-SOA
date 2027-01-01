import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThanOrEqual, Repository } from 'typeorm';
import { RESERVATION_POLICY_CONFIG } from '../../common/constants/circulation.constants.js';
import { appendNote } from '../../common/utils/append-note.js';
import { formatVietnamDate } from '../../common/utils/circulation-date.js';
import { lockBooks, lockReader } from '../../common/database/reader-lock.js';
import {
  FineStatus,
  LoanDetailStatus,
  ReservationStatus,
} from '../../common/enums/circulation.enum.js';
import { CatalogClientService } from '../../integration/catalog-client.service.js';
import { ReaderClientService, type ReaderProfile } from '../../integration/reader-client.service.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { CancelReservationDto } from './dto/cancel-reservation.dto.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { QueryReservationsDto } from './dto/query-reservations.dto.js';
import { Reservation } from './entities/reservation.entity.js';
import {
  BORROW_REQUEST_NOTE,
  pickupDeadline,
  ReservationQueueService,
} from './reservation-queue.service.js';

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Reservation)
    private readonly reservationRepo: Repository<Reservation>,
    private readonly readerClient: ReaderClientService,
    private readonly catalogClient: CatalogClientService,
    private readonly queue: ReservationQueueService,
  ) {}

  async createReservation(
    dto: CreateReservationDto, authHeader?: string, verifiedReader?: ReaderProfile,
    mode: 'RESERVATION' | 'BORROW_REQUEST' = 'RESERVATION',
  ) {
    const targetBookId = String(dto.bookId);

    // 1. Xác thực độc giả qua Reader Service (tồn tại & thẻ ACTIVE)
    await this.readerClient.validateReaderForBorrowing(
      dto.readerId,
      authHeader,
      verifiedReader,
    );

    // 2. Kiểm tra đầu sách và bản sao qua Catalog Service
    const bookInfo = await this.catalogClient.getBookAvailability(
      targetBookId,
      authHeader,
    );

    if (bookInfo.totalCopies === 0) {
      throw new ConflictException(
        `Đầu sách (ID: ${targetBookId}) hiện chưa có bản sao vật lý nào trong thư viện để đặt trước.`,
      );
    }

    try {
      return await this.dataSource.transaction(async (manager) => {
        // Khóa rồi mới kiểm tra, để hai yêu cầu cùng lúc không cùng đi qua
        await lockReader(manager, dto.readerId);
        await lockBooks(manager, [targetBookId]);

        // 3. Kiểm tra độc giả không có khoản phạt chưa thanh toán
        const unpaidFineCount = await manager.count(Fine, {
          where: {
            readerId: dto.readerId,
            status: In([FineStatus.UNPAID, FineStatus.PARTIALLY_PAID]),
          },
        });
        if (unpaidFineCount > 0) {
          throw new BadRequestException(
            `Độc giả (ID: ${dto.readerId}) đang có ${unpaidFineCount} khoản phạt chưa thanh toán hoàn tất, không thể đặt trước sách.`,
          );
        }

        // 4. Kiểm tra độc giả có đang mượn chính đầu sách này hay không
        const currentlyBorrowingSameBook = await manager
          .createQueryBuilder(LoanDetail, 'detail')
          .innerJoin('detail.loan', 'loan')
          .where('loan.readerId = :readerId', { readerId: dto.readerId })
          .andWhere('detail.bookId = :bookId', { bookId: targetBookId })
          .andWhere('detail.status IN (:...statuses)', {
            statuses: [LoanDetailStatus.BORROWED, LoanDetailStatus.OVERDUE],
          })
          .getCount();

        if (currentlyBorrowingSameBook > 0) {
          throw new ConflictException(
            'Bạn đang mượn đầu sách này. Vui lòng trả sách trước khi đăng ký mượn lại.'
          );
        }

        // 5. Ngăn chặn yêu cầu đặt trước trùng lặp cho cùng (readerId, bookId)
        const existingActiveReservation = await manager.findOne(Reservation, {
          where: {
            readerId: dto.readerId,
            bookId: targetBookId,
            status: In([
              ReservationStatus.PENDING,
              ReservationStatus.READY_FOR_PICKUP,
            ]),
          },
        });

        if (existingActiveReservation) {
          throw new ConflictException(
            `Độc giả (ID: ${dto.readerId}) đã có yêu cầu đặt trước đang hoạt động (Mã: ${existingActiveReservation.reservationCode}, Trạng thái: ${existingActiveReservation.status}) cho đầu sách này.`,
          );
        }

        // 6. Giới hạn số yêu cầu đang mở, cấu hình bằng RESERVATION_MAX_ACTIVE_PER_READER
        const currentActiveCount = await manager.count(Reservation, {
          where: {
            readerId: dto.readerId,
            status: In([
              ReservationStatus.PENDING,
              ReservationStatus.READY_FOR_PICKUP,
            ]),
          },
        });
        if (
          currentActiveCount >=
          RESERVATION_POLICY_CONFIG.MAX_ACTIVE_RESERVATIONS_PER_READER
        ) {
          throw new BadRequestException(
            `Độc giả đã đạt giới hạn tối đa ${RESERVATION_POLICY_CONFIG.MAX_ACTIVE_RESERVATIONS_PER_READER} yêu cầu đặt trước đang hoạt động.`,
          );
        }

        // 7. So số bản trên kệ với số người đã đăng ký trước
        const shelf = await this.catalogClient.getAvailableCopyIds(targetBookId, authHeader);
        const waiting = await this.queue.findPending(manager, targetBookId);

        if (mode === 'BORROW_REQUEST' && shelf.length === 0) {
          throw new ConflictException(
            'Sách vừa hết bản sao sẵn sàng. Vui lòng đặt trước hoặc làm mới.',
          );
        }
        if (mode === 'RESERVATION' && shelf.length > waiting.length) {
          throw new ConflictException(
            `Đầu sách (ID: ${targetBookId}) hiện đang có ${shelf.length - waiting.length} bản sao khả dụng (AVAILABLE). Độc giả có thể mượn trực tiếp thay vì đặt trước.`,
          );
        }

        // Các bản trên kệ đã có người đăng ký hết thì xếp hàng như đặt trước
        const borrowNow = mode === 'BORROW_REQUEST' && shelf.length > waiting.length;
        const expiresAt = borrowNow ? pickupDeadline() : null;

        const saved = await manager.save(
          Reservation,
          manager.create(Reservation, {
            reservationCode: this.generateReservationCode(),
            readerId: dto.readerId,
            bookId: targetBookId,
            bookCopyId: null,
            reservedAt: new Date(),
            expiresAt,
            fulfilledAt: null,
            cancelledAt: null,
            status: ReservationStatus.PENDING,
            notes: borrowNow ? BORROW_REQUEST_NOTE : (dto.notes ?? null),
          }),
        );
        const queuePosition = waiting.length + 1;

        let message = 'Tạo yêu cầu đặt trước sách thành công.';
        if (expiresAt) {
          message = `Đã đăng ký mượn sách. Vui lòng đến thư viện nhận sách trước ngày ${formatVietnamDate(expiresAt)}.`;
        } else if (mode === 'BORROW_REQUEST') {
          message = `Các bản trên kệ đã có người đăng ký trước. Bạn được xếp vào hàng đợi đặt trước, vị trí ${queuePosition}.`;
        }

        return {
          message,
          data: { ...saved, bookTitle: bookInfo.title ?? null, queuePosition },
        };
      });
    } catch (error: any) {
      // Hai yêu cầu cùng lúc vẫn bị chặn bởi Filtered Unique Index nếu khóa không có tác dụng
      if (String(error?.message || '').includes('UX_reservations_active_reader_book')) {
        throw new ConflictException(
          `Độc giả (ID: ${dto.readerId}) đã có yêu cầu đặt trước đang hoạt động cho đầu sách này.`,
        );
      }
      throw error;
    }
  }

  async findAll(query: QueryReservationsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.reservationRepo.createQueryBuilder('reservation');

    if (query.status) {
      qb.andWhere('reservation.status = :status', { status: query.status });
    }

    if (query.readerId) {
      qb.andWhere('reservation.readerId = :readerId', {
        readerId: query.readerId,
      });
    }

    if (query.bookId) {
      qb.andWhere('reservation.bookId = :bookId', {
        bookId: String(query.bookId),
      });
    }

    qb.orderBy('reservation.reservedAt', 'ASC')
      .addOrderBy('reservation.id', 'ASC')
      .skip(skip)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByReader(readerId: number, query: QueryReservationsDto) {
    return this.findAll({
      ...query,
      readerId,
    });
  }

  async findOne(id: string) {
    const reservation = await this.reservationRepo.findOne({
      where: { id: String(id) },
      relations: {
        loan: true,
      },
    });

    if (!reservation) {
      throw new NotFoundException(
        `Không tìm thấy yêu cầu đặt trước với ID = ${id}.`,
      );
    }

    let queuePosition: number | null = null;
    if (reservation.status === ReservationStatus.PENDING) {
      // Xếp hàng theo thứ tự đăng ký
      queuePosition = await this.reservationRepo.count({
        where: {
          bookId: reservation.bookId,
          status: ReservationStatus.PENDING,
          id: LessThanOrEqual(reservation.id),
        },
      });
    }

    return {
      data: {
        ...reservation,
        queuePosition,
      },
    };
  }

  async cancelReservation(
    id: string,
    dto: CancelReservationDto,
    authHeader?: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const reservationOwner = await queryRunner.manager.findOne(Reservation, {
        where: { id: String(id) },
        select: { id: true, readerId: true, bookId: true },
      });
      if (reservationOwner) {
        await lockReader(queryRunner.manager, reservationOwner.readerId);
        await lockBooks(queryRunner.manager, [reservationOwner.bookId]);
      }

      const reservation = await queryRunner.manager.findOne(Reservation, {
        where: { id: String(id) },
      });

      if (!reservation) {
        throw new NotFoundException(
          `Không tìm thấy yêu cầu đặt trước với ID = ${id}.`,
        );
      }

      // Kiểm tra chủ sở hữu nếu truyền readerId
      if (
        dto.readerId !== undefined &&
        Number(reservation.readerId) !== Number(dto.readerId)
      ) {
        throw new ForbiddenException(
          `Yêu cầu đặt trước (ID: ${id}) không thuộc về độc giả ID = ${dto.readerId}.`,
        );
      }

      // Chỉ cho phép hủy khi yêu cầu chưa được xử lý hoàn tất/hủy/hết hạn
      const cancellableStatuses = [
        ReservationStatus.PENDING,
        ReservationStatus.READY_FOR_PICKUP,
      ];
      if (!cancellableStatuses.includes(reservation.status)) {
        throw new ConflictException(
          `Yêu cầu đặt trước (ID: ${id}) đang ở trạng thái [${reservation.status}], không thể hủy.`,
        );
      }

      const previousStatus = reservation.status;
      const assignedCopyId = reservation.bookCopyId;

      reservation.status = ReservationStatus.CANCELLED;
      reservation.cancelledAt = new Date();
      reservation.bookCopyId = null;
      if (dto.notes) {
        reservation.notes = appendNote(reservation.notes, dto.notes, 'Hủy');
      }

      // Không ghi đè trạng thái nếu thủ thư vừa xác nhận giao sách.
      const changed = await queryRunner.manager.update(Reservation,
        { id: reservation.id, status: previousStatus },
        { status: reservation.status, cancelledAt: reservation.cancelledAt,
          bookCopyId: null, notes: reservation.notes },
      );
      if (changed.affected !== 1) {
        throw new ConflictException('Yêu cầu đã thay đổi. Vui lòng làm mới.');
      }
      const saved = reservation;

      // Bản sao đang giữ được chuyển cho người kế tiếp, hoặc trả về kệ nếu không ai chờ
      if (
        previousStatus === ReservationStatus.READY_FOR_PICKUP &&
        assignedCopyId
      ) {
        await this.queue.releaseCopy(
          queryRunner.manager,
          reservation.bookId,
          String(assignedCopyId),
          authHeader,
        );
      }

      await queryRunner.commitTransaction();

      return {
        message: 'Hủy yêu cầu đặt trước thành công.',
        data: saved,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private generateReservationCode(): string {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `RSV-${datePart}-${randomPart}`;
  }
}