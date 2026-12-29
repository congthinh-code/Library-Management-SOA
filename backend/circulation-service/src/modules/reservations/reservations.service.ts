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

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Reservation)
    private readonly reservationRepo: Repository<Reservation>,
    @InjectRepository(LoanDetail)
    private readonly loanDetailRepo: Repository<LoanDetail>,
    @InjectRepository(Fine)
    private readonly fineRepo: Repository<Fine>,
    private readonly readerClient: ReaderClientService,
    private readonly catalogClient: CatalogClientService,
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

    // 2. Kiểm tra độc giả không có khoản phạt chưa thanh toán
    const unpaidFineCount = await this.fineRepo.count({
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

    // 3. Kiểm tra đầu sách và tình trạng bản sao qua Catalog Service
    const bookInfo = await this.catalogClient.getBookAvailability(
      targetBookId,
      authHeader,
    );

    if (bookInfo.totalCopies === 0) {
      throw new ConflictException(
        `Đầu sách (ID: ${targetBookId}) hiện chưa có bản sao vật lý nào trong thư viện để đặt trước.`,
      );
    }

    if (mode === 'BORROW_REQUEST' && bookInfo.availableCopies <= 0) {
      throw new ConflictException('Sách vừa hết bản sao sẵn sàng. Vui lòng đặt trước hoặc làm mới.');
    }

    if (mode === 'RESERVATION' && bookInfo.availableCopies > 0) {
      throw new ConflictException(
        `Đầu sách (ID: ${targetBookId}) hiện đang có ${bookInfo.availableCopies} bản sao khả dụng (AVAILABLE). Độc giả có thể mượn trực tiếp thay vì đặt trước.`,
      );
    }

    // 4. Kiểm tra độc giả có đang mượn chính đầu sách này hay không
    const currentlyBorrowingSameBook = await this.loanDetailRepo
      .createQueryBuilder('detail')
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
    const existingActiveReservation = await this.reservationRepo.findOne({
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

    // 6. Áp dụng giới hạn số lượng đặt trước tối đa (nếu nhóm đã cấu hình)
    // TODO: Nhóm cần chốt và cấu hình RESERVATION_MAX_ACTIVE_PER_READER trong .env
    if (RESERVATION_POLICY_CONFIG.MAX_ACTIVE_RESERVATIONS_PER_READER !== null) {
      const currentActiveCount = await this.reservationRepo.count({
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
    }

    // 7. Tạo yêu cầu đặt trước trong transaction và tính vị trí hàng đợi tham khảo (FIFO)
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const now = new Date();
      const reservation = queryRunner.manager.create(Reservation, {
        reservationCode: this.generateReservationCode(),
        readerId: dto.readerId,
        bookId: targetBookId,
        bookCopyId: null,
        reservedAt: now,
        expiresAt: null,
        fulfilledAt: null,
        cancelledAt: null,
        status: ReservationStatus.PENDING,
        notes: dto.notes ?? null,
      });

      const saved = await queryRunner.manager.save(Reservation, reservation);

      // TODO: Nhóm xác nhận quy tắc xếp hàng (mặc định đang tính theo thứ tự thời gian đặt FIFO: reserved_at ASC, id ASC)
      const queuePosition = await queryRunner.manager.count(Reservation, {
        where: {
          bookId: targetBookId,
          status: ReservationStatus.PENDING,
          id: LessThanOrEqual(saved.id),
        },
      });

      await queryRunner.commitTransaction();

      return {
        message: mode === 'BORROW_REQUEST'
          ? 'Đã đăng ký mượn sách. Vui lòng đến thư viện để thủ thư xác nhận khi giao sách.'
          : 'Tạo yêu cầu đặt trước sách thành công.',
        data: {
          ...saved,
          bookTitle: bookInfo.title ?? null,
          queuePosition,
        },
      };
    } catch (error: any) {
      await queryRunner.rollbackTransaction();
      // Bắt lỗi Filtered Unique Index UX_reservations_active_reader_book khi 2 request gửi đồng thời
      if (
        String(error?.message || '').includes(
          'UX_reservations_active_reader_book',
        )
      ) {
        throw new ConflictException(
          `Độc giả (ID: ${dto.readerId}) đã có yêu cầu đặt trước đang hoạt động cho đầu sách này.`,
        );
      }
      throw error;
    } finally {
      await queryRunner.release();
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
      // TODO: Nhóm xác nhận quy tắc xếp hàng (mặc định FIFO theo id/reservedAt)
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
        reservation.notes = reservation.notes
          ? `${reservation.notes} | Hủy: ${dto.notes}`
          : dto.notes;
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

      // Nếu yêu cầu đang ở READY_FOR_PICKUP và đã giữ 1 bản sao cụ thể, trả bản sao đó về AVAILABLE
      // (hoặc chuyển cho người kế tiếp trong hàng đợi nếu nhóm bổ sung luồng tự động điều phối)
      if (
        previousStatus === ReservationStatus.READY_FOR_PICKUP &&
        assignedCopyId
      ) {
        await this.catalogClient.updateCopyStatus(
          String(assignedCopyId),
          'AVAILABLE',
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

  /**
   * Phương thức nội bộ hỗ trợ phân bổ bản sao khả dụng cho yêu cầu đặt trước đầu hàng đợi
   * khi có bản sao được trả về (có thể gọi từ ReturnsService hoặc endpoint điều phối).
   */
  async allocateNextAvailableCopy(
    bookId: string,
    bookCopyId: string,
    authHeader?: string,
  ): Promise<Reservation | null> {
    const nextPending = await this.reservationRepo.findOne({
      where: {
        bookId: String(bookId),
        status: ReservationStatus.PENDING,
      },
      order: {
        reservedAt: 'ASC',
        id: 'ASC',
      },
    });

    if (!nextPending) {
      return null;
    }

    const now = new Date();
    nextPending.status = ReservationStatus.READY_FOR_PICKUP;
    nextPending.bookCopyId = String(bookCopyId);

    // TODO: Tính expiresAt dựa trên RESERVATION_HOLD_HOURS sau khi nhóm thống nhất thời gian giữ sách
    if (RESERVATION_POLICY_CONFIG.HOLD_DURATION_HOURS !== null) {
      nextPending.expiresAt = new Date(
        now.getTime() +
          RESERVATION_POLICY_CONFIG.HOLD_DURATION_HOURS * 60 * 60 * 1000,
      );
    }

    await this.catalogClient.updateCopyStatus(
      String(bookCopyId),
      'RESERVED',
      authHeader,
    );

    return this.reservationRepo.save(nextPending);
  }

  private generateReservationCode(): string {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `RSV-${datePart}-${randomPart}`;
  }
}