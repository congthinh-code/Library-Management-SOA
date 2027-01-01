import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { CIRCULATION_RULES } from '../../common/constants/circulation.constants.js';
import { lockBooks, lockReader } from '../../common/database/reader-lock.js';
import {
  FineStatus,
  LoanDetailStatus,
  LoanStatus,
  ReservationStatus,
} from '../../common/enums/circulation.enum.js';
import { AuthContext } from '../../common/guards/loan-access.guard.js';
import {
  BookCopyInfo,
  CatalogClientService,
} from '../../integration/catalog-client.service.js';
import { ReaderClientService } from '../../integration/reader-client.service.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { RenewalRequest } from '../renewals/entities/renewal-request.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
import { ReservationQueueService } from '../reservations/reservation-queue.service.js';
import { CreateLoanDto } from './dto/create-loan.dto.js';
import {
  CreateLoanEnvelopeResponseDto,
  LoanResponseDto,
} from './dto/loan-response.dto.js';
import { QueryLoansDto } from './dto/query-loans.dto.js';
import { LoanDetail } from './entities/loan-detail.entity.js';
import { Loan } from './entities/loan.entity.js';

interface IdempotencyRecord {
  expiresAt: number;
  response: CreateLoanEnvelopeResponseDto;
}

@Injectable()
export class LoansService {
  private readonly logger = new Logger(LoansService.name);
  private readonly idempotencyCache = new Map<string, IdempotencyRecord>();

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Loan)
    private readonly loanRepository: Repository<Loan>,
    @InjectRepository(LoanDetail)
    private readonly loanDetailRepository: Repository<LoanDetail>,
    @InjectRepository(Fine)
    private readonly fineRepository: Repository<Fine>,
    @InjectRepository(Reservation)
    private readonly reservationRepository: Repository<Reservation>,
    @InjectRepository(Violation)
    private readonly violationRepository: Repository<Violation>,
    @InjectRepository(RenewalRequest)
    private readonly renewalRepository: Repository<RenewalRequest>,
    private readonly readerClient: ReaderClientService,
    private readonly catalogClient: CatalogClientService,
    private readonly reservationQueue: ReservationQueueService,
  ) {}

  // =========================================================================
  // 1. TẠO PHIẾU MƯỢN SÁCH (CREATE LOAN)
  // =========================================================================

  async createLoan(
    dto: CreateLoanDto,
    idempotencyKey?: string,
    authHeader?: string,
  ): Promise<CreateLoanEnvelopeResponseDto> {
    // 0. Kiểm tra Idempotency-Key chống tạo giao dịch trùng khi client retry
    if (idempotencyKey) {
      this.cleanupExpiredIdempotencyKeys();
      const cached = this.idempotencyCache.get(idempotencyKey);
      if (cached && cached.expiresAt > Date.now()) {
        this.logger.log(
          `Trả về kết quả đã xử lý trước đó cho Idempotency-Key: ${idempotencyKey}`,
        );
        return cached.response;
      }
    }

    const now = new Date();
    const dueDate = dto.dueDate
      ? new Date(dto.dueDate)
      : this.calculateDefaultDueDate(now);

    if (dueDate <= now) {
      throw new BadRequestException(
        'Ngày hẹn trả (dueDate) phải lớn hơn thời điểm mượn hiện tại.',
      );
    }

    // 1. Kiểm tra độc giả và trạng thái thẻ qua Reader Service
    await this.readerClient.validateReaderForBorrowing(dto.readerId, authHeader);

    // 2. Kiểm tra điều kiện mượn nội bộ trong schema circulation:
    // - Chặn mượn nếu có sách quá hạn
    // - Chặn mượn nếu đang nợ tiền phạt
    // - Tổng số sách đang mượn + sách mới không vượt quá 5 cuốn
    await this.validateReaderCirculationEligibility(
      dto.readerId,
      dto.items.length,
      now,
    );

    // 3. Kiểm tra từng bản sao sách qua Catalog Service & trạng thái đang mượn nội bộ
    const copyIds = dto.items.map((item) => item.bookCopyId);
    const activeBorrowedCopies = await this.loanDetailRepository.find({
      where: {
        bookCopyId: In(copyIds),
        status: In([LoanDetailStatus.BORROWED, LoanDetailStatus.OVERDUE]),
      },
    });

    if (activeBorrowedCopies.length > 0) {
      const busyIds = activeBorrowedCopies.map((c) => c.bookCopyId).join(', ');
      throw new ConflictException(
        `Các bản sao sách sau đang được mượn trên hệ thống: [${busyIds}].`,
      );
    }

    // Giao sách theo yêu cầu đã đăng ký: chỉ một bản sao, đúng đầu sách.
    let expectedReservation: Reservation | null = null;
    if (dto.reservationId) {
      if (dto.items.length !== 1) {
        throw new BadRequestException('Chọn đúng một bản sao cho yêu cầu.');
      }
      expectedReservation = await this.reservationRepository.findOne({
        where: { id: dto.reservationId },
      });
      if (!expectedReservation || Number(expectedReservation.readerId) !== Number(dto.readerId)
        || ![ReservationStatus.PENDING, ReservationStatus.READY_FOR_PICKUP].includes(expectedReservation.status)) {
        throw new ConflictException('Yêu cầu không còn chờ xử lý.');
      }
      if (expectedReservation.expiresAt && new Date(expectedReservation.expiresAt) <= now) {
        throw new ConflictException('Yêu cầu đã quá hạn nhận sách.');
      }
    }

    const verifiedCopies = new Map<string, BookCopyInfo>();
    for (const item of dto.items) {
      const copyInfo = expectedReservation
        ? await this.catalogClient.getCopyById(item.bookCopyId, authHeader)
        : await this.catalogClient.getAndValidateCopy(item.bookCopyId, authHeader);
      if (expectedReservation) {
        if (String(copyInfo.bookId) !== String(expectedReservation.bookId)) {
          throw new BadRequestException('Bản sao không thuộc đầu sách đã đăng ký.');
        }
        const ready = expectedReservation.status === ReservationStatus.READY_FOR_PICKUP;
        if (ready && String(expectedReservation.bookCopyId) !== String(item.bookCopyId)) {
          throw new ConflictException('Phải chọn đúng bản sao đã phân bổ.');
        }
        const status = String(copyInfo.status).toUpperCase();
        if (status !== 'AVAILABLE' && !(ready && status === 'RESERVED')) {
          throw new ConflictException('Bản sao không còn sẵn sàng giao. Vui lòng làm mới.');
        }
      }
      verifiedCopies.set(item.bookCopyId, copyInfo);
    }

    // 4. Thực thi lưu Database trong Transaction SQL + Cập nhật Catalog Service có Bù trừ (Saga)
    const confirmedCatalogCopyIds: string[] = [];
    let sqlCommitted = false;

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Kiểm tra lại điều kiện mượn khi đã có khóa: số sách và nợ phạt có thể vừa thay đổi
      await lockReader(queryRunner.manager, dto.readerId);
      await this.validateReaderCirculationEligibility(
        dto.readerId,
        dto.items.length,
        now,
        queryRunner.manager,
      );

      const bookIds = [
        ...new Set([...verifiedCopies.values()].map((copy) => String(copy.bookId))),
      ];
      await lockBooks(queryRunner.manager, bookIds);

      if (expectedReservation) {
        const alreadyBorrowing = await queryRunner.manager
          .createQueryBuilder(LoanDetail, 'detail')
          .innerJoin('detail.loan', 'loan')
          .where('loan.readerId = :readerId', { readerId: dto.readerId })
          .andWhere('detail.bookId = :bookId', { bookId: expectedReservation.bookId })
          .andWhere('detail.status IN (:...statuses)', {
            statuses: [LoanDetailStatus.BORROWED, LoanDetailStatus.OVERDUE],
          }).getCount();
        if (alreadyBorrowing > 0) {
          throw new ConflictException('Độc giả đang mượn đầu sách này.');
        }
      }

      // Nếu mượn từ phiếu đặt trước, kiểm tra lại trạng thái phiếu sau khi có khóa
      if (dto.reservationId) {
        const reservation = await queryRunner.manager.findOne(Reservation, {
          where: { id: dto.reservationId },
        });
        if (!reservation) {
          throw new BadRequestException(
            `Không tìm thấy phiếu đặt trước ID = ${dto.reservationId}.`,
          );
        }
        if (reservation.readerId !== dto.readerId) {
          throw new BadRequestException(
            'Phiếu đặt trước không thuộc về độc giả này.',
          );
        }
        if (
          ![
            ReservationStatus.PENDING,
            ReservationStatus.READY_FOR_PICKUP,
          ].includes(reservation.status)
        ) {
          throw new ConflictException(
            `Phiếu đặt trước đang ở trạng thái [${reservation.status}], không thể chuyển thành phiếu mượn.`,
          );
        }

        if (
          !expectedReservation ||
          reservation.status !== expectedReservation.status ||
          String(reservation.bookCopyId) !== String(expectedReservation.bookCopyId)
        ) {
          throw new ConflictException('Yêu cầu vừa thay đổi. Vui lòng làm mới.');
        }
      } else {
        const ownRequest = await this.reservationQueue.findActiveOfReader(
          queryRunner.manager,
          dto.readerId,
          bookIds,
        );
        if (ownRequest) {
          throw new ConflictException(
            `Độc giả đã có yêu cầu ${ownRequest.reservationCode} cho đầu sách này. Hãy giao sách từ yêu cầu đó.`,
          );
        }
      }

      // Sách đã giữ riêng thì giao luôn. Sách trên kệ phải còn đủ cho người đăng ký trước.
      if (expectedReservation?.status !== ReservationStatus.READY_FOR_PICKUP) {
        for (const bookId of bookIds) {
          await this.reservationQueue.assertMayTakeFromShelf(
            queryRunner.manager,
            bookId,
            copyIds.filter((id) => String(verifiedCopies.get(id)!.bookId) === bookId),
            dto.reservationId,
            authHeader,
          );
        }
      }

      if (expectedReservation) {
        const changed = await queryRunner.manager.update(
          Reservation,
          { id: expectedReservation.id, status: expectedReservation.status },
          {
            status: ReservationStatus.FULFILLED,
            fulfilledAt: now,
            bookCopyId: dto.items[0].bookCopyId,
          },
        );
        if (changed.affected !== 1) {
          throw new ConflictException('Yêu cầu đã được xử lý. Vui lòng làm mới.');
        }
      }

      // Tạo phiếu mượn (Loan)
      const loan = queryRunner.manager.create(Loan, {
        loanCode: this.generateLoanCode(now),
        readerId: dto.readerId,
        reservationId: dto.reservationId ?? null,
        staffId: dto.staffId ?? null,
        borrowDate: now,
        dueDate,
        status: LoanStatus.BORROWED,
        notes: dto.notes ?? null,
      });

      const savedLoan = await queryRunner.manager.save(Loan, loan);

      // Tạo chi tiết từng cuốn sách mượn (LoanDetail)
      const detailEntities = dto.items.map((item) => {
        const copyInfo = verifiedCopies.get(item.bookCopyId)!;
        return queryRunner.manager.create(LoanDetail, {
          loanId: savedLoan.id,
          bookId: String(copyInfo.bookId),
          bookCopyId: String(item.bookCopyId),
          dueDate,
          returnDate: null,
          renewalCount: 0,
          returnCondition: null,
          status: LoanDetailStatus.BORROWED,
          notes: item.notes ?? null,
        });
      });

      const savedDetails = await queryRunner.manager.save(
        LoanDetail,
        detailEntities,
      );

      // Gọi Catalog Service xác nhận chuyển trạng thái từng bản sao sang BORROWED
      for (const item of dto.items) {
        await this.catalogClient.updateCopyStatus(
          item.bookCopyId,
          'BORROWED',
          authHeader,
        );
        confirmedCatalogCopyIds.push(item.bookCopyId);
      }

      // Commit Transaction SQL Server
      await queryRunner.commitTransaction();
      sqlCommitted = true;

      const response: CreateLoanEnvelopeResponseDto = {
        data: this.mapToResponseDto(savedLoan, savedDetails),
        message: 'Tạo phiếu mượn sách thành công',
      };

      if (idempotencyKey) {
        this.idempotencyCache.set(idempotencyKey, {
          expiresAt: Date.now() + CIRCULATION_RULES.IDEMPOTENCY_TTL_MS,
          response,
        });
      }

      return response;
    } catch (error) {
      // 1. Rollback Transaction trong SQL Server
      if (queryRunner.isTransactionActive) {
        await queryRunner.rollbackTransaction();
      }

      // 2. Bù trừ (Compensating Action): Trả lại trạng thái AVAILABLE cho các bản sao đã cập nhật trên Catalog Service
      if (!sqlCommitted && confirmedCatalogCopyIds.length > 0) {
        this.logger.warn(
          `Giao dịch tạo phiếu mượn thất bại. Tiến hành bù trừ trạng thái AVAILABLE trên Catalog Service cho: [${confirmedCatalogCopyIds.join(', ')}]`,
        );
        for (const copyId of confirmedCatalogCopyIds) {
          try {
            await this.catalogClient.updateCopyStatus(
              copyId,
              verifiedCopies.get(copyId)?.status === 'RESERVED' ? 'RESERVED' : 'AVAILABLE',
              authHeader,
            );
          } catch (rollbackErr) {
            this.logger.error(
              `[CRITICAL] Bù trừ thất bại cho bookCopyId=${copyId}. Cần đối soát thủ công!`,
              rollbackErr instanceof Error
                ? rollbackErr.stack
                : String(rollbackErr),
            );
          }
        }
      }

      // Xử lý lỗi trùng lặp Filtered Unique Index từ SQL Server (Mã lỗi 2601 / 2627)
      const dbError = error as { number?: number; message?: string };
      if (dbError.number === 2601 || dbError.number === 2627) {
        throw new ConflictException(
          'Một trong các bản sao sách vừa được độc giả khác mượn. Vui lòng kiểm tra lại.',
        );
      }

      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  // =========================================================================
  // 2. TRA CỨU LỊCH SỬ & DANH SÁCH KHOẢN MƯỢN (LOAN HISTORY)
  // =========================================================================

  async findAllLoans(query: QueryLoansDto, authContext: AuthContext) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const sortOrder = query.sortOrder ?? 'DESC';

    // Nếu không phải Staff -> ép buộc chỉ lọc theo readerId của chính độc giả đang đăng nhập
    const effectiveReaderId = authContext.isStaff
      ? query.readerId
      : authContext.readerId!;

    if (
      !authContext.isStaff &&
      query.readerId !== undefined &&
      Number(query.readerId) !== Number(authContext.readerId)
    ) {
      throw new ForbiddenException(
        'Độc giả không có quyền tra cứu danh sách mượn của độc giả khác.',
      );
    }

    if (query.fromDate && query.toDate) {
      if (new Date(query.fromDate) > new Date(query.toDate)) {
        throw new BadRequestException('fromDate không được lớn hơn toDate.');
      }
    }

    const qb = this.loanRepository
      .createQueryBuilder('loan')
      .leftJoinAndSelect('loan.details', 'details')
      .leftJoinAndSelect('details.renewalRequests', 'renewalRequests')
      .leftJoinAndSelect('loan.violations', 'violations')
      .leftJoinAndSelect('violations.fine', 'fine')
      .leftJoinAndSelect('loan.reservation', 'reservation');

    if (effectiveReaderId !== undefined) {
      qb.andWhere('loan.readerId = :readerId', {
        readerId: effectiveReaderId,
      });
    }

    if (query.status) {
      qb.andWhere('loan.status = :status', { status: query.status });
    }

    if (query.detailStatus) {
      qb.andWhere('details.status = :detailStatus', {
        detailStatus: query.detailStatus,
      });
    }

    if (query.overdueOnly) {
      qb.andWhere(
        '(loan.status = :overdueStatus OR (details.status IN (:...activeStatuses) AND details.dueDate < :now))',
        {
          overdueStatus: LoanStatus.OVERDUE,
          activeStatuses: [LoanDetailStatus.BORROWED, LoanDetailStatus.OVERDUE],
          now: new Date(),
        },
      );
    }

    if (query.fromDate) {
      qb.andWhere('loan.borrowDate >= :fromDate', {
        fromDate: new Date(query.fromDate),
      });
    }

    if (query.toDate) {
      const toEndOfDay = new Date(query.toDate);
      if (query.toDate.length <= 10) {
        toEndOfDay.setHours(23, 59, 59, 999);
      }
      qb.andWhere('loan.borrowDate <= :toDate', { toDate: toEndOfDay });
    }

    if (query.bookId) {
      qb.andWhere('details.bookId = :bookId', {
        bookId: String(query.bookId),
      });
    }

    if (query.bookCopyId) {
      qb.andWhere('details.bookCopyId = :bookCopyId', {
        bookCopyId: String(query.bookCopyId),
      });
    }

    qb.distinct(true)
      .orderBy('loan.borrowDate', sortOrder)
      .addOrderBy('loan.id', sortOrder)
      .skip(skip)
      .take(limit);

    const [loans, total] = await qb.getManyAndCount();
    const now = new Date();

    // TODO: Nếu nhóm bổ sung API batch GET /books?ids=... bên Catalog Service và GET /readers?ids=... bên Reader Service,
    // có thể gọi bổ sung tại đây để gắn kèm bookTitle và readerName cho danh sách phân trang.

    return {
      data: loans.map((loan) => this.formatLoanHistoryItem(loan, now)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getReaderLoanHistory(
    readerId: number,
    query: QueryLoansDto,
    authContext: AuthContext,
    authHeader?: string,
  ) {
    // 1. Kiểm tra quyền sở hữu dữ liệu
    if (
      !authContext.isStaff &&
      Number(authContext.readerId) !== Number(readerId)
    ) {
      throw new ForbiddenException(
        `Độc giả (ID: ${authContext.readerId}) không có quyền xem lịch sử mượn sách của độc giả ID = ${readerId}.`,
      );
    }

    // 2. Xác thực độc giả tồn tại qua Reader Service (trả 404 nếu độc giả không tồn tại)
    const readerProfile = await this.fetchReaderProfileSafe(
      readerId,
      authHeader,
    );

    // 3. Lấy danh sách phiếu mượn có phân trang và bộ lọc
    const paginatedLoans = await this.findAllLoans(
      {
        ...query,
        readerId,
      },
      authContext,
    );

    // 4. Tổng hợp toàn cảnh hoạt động lưu thông của độc giả
    const now = new Date();

    const allDetails = await this.loanDetailRepository
      .createQueryBuilder('detail')
      .innerJoinAndSelect('detail.loan', 'loan')
      .where('loan.readerId = :readerId', { readerId })
      .orderBy('loan.borrowDate', 'DESC')
      .getMany();

    const currentlyBorrowedBooks = allDetails
      .filter(
        (d) =>
          d.status === LoanDetailStatus.BORROWED ||
          d.status === LoanDetailStatus.OVERDUE,
      )
      .map((d) => ({
        loanDetailId: d.id,
        loanId: d.loanId,
        loanCode: d.loan?.loanCode,
        bookId: d.bookId,
        bookCopyId: d.bookCopyId,
        borrowDate: d.loan?.borrowDate,
        dueDate: d.dueDate,
        renewalCount: d.renewalCount,
        status: d.status,
        isOverdue:
          d.status === LoanDetailStatus.OVERDUE || new Date(d.dueDate) < now,
      }));

    const overdueBooks = currentlyBorrowedBooks.filter((item) => item.isOverdue);

    const returnedBooks = allDetails
      .filter(
        (d) =>
          d.status === LoanDetailStatus.RETURNED ||
          d.status === LoanDetailStatus.LOST ||
          d.returnDate !== null,
      )
      .map((d) => ({
        loanDetailId: d.id,
        loanId: d.loanId,
        loanCode: d.loan?.loanCode,
        bookId: d.bookId,
        bookCopyId: d.bookCopyId,
        borrowDate: d.loan?.borrowDate,
        dueDate: d.dueDate,
        returnDate: d.returnDate,
        returnCondition: d.returnCondition,
        status: d.status,
      }));

    const [renewals, reservations, violations, fines] = await Promise.all([
      this.renewalRepository.find({
        where: { readerId },
        relations: { loanDetail: true },
        order: { createdAt: 'DESC' },
      }),
      this.reservationRepository.find({
        where: { readerId },
        order: { reservedAt: 'DESC' },
      }),
      this.violationRepository.find({
        where: { readerId },
        relations: { fine: true },
        order: { recordedAt: 'DESC' },
      }),
      this.fineRepository.find({
        where: { readerId },
        relations: { violation: true },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const unpaidFines = fines.filter(
      (f) =>
        f.status === FineStatus.UNPAID ||
        f.status === FineStatus.PARTIALLY_PAID,
    );
    const totalUnpaidAmount = unpaidFines.reduce(
      (sum, f) => sum + Math.max(0, Number(f.amount) - Number(f.paidAmount)),
      0,
    );

    return {
      reader: readerProfile,
      summary: {
        totalLoans: paginatedLoans.meta.total,
        currentlyBorrowedCount: currentlyBorrowedBooks.length,
        overdueCount: overdueBooks.length,
        returnedCount: returnedBooks.length,
        renewalCount: renewals.length,
        reservationCount: reservations.length,
        violationCount: violations.length,
        unpaidFineCount: unpaidFines.length,
        totalUnpaidFineAmount: Number(totalUnpaidAmount.toFixed(2)),
      },
      loans: paginatedLoans.data,
      meta: paginatedLoans.meta,
      activityBreakdown: {
        currentlyBorrowedBooks,
        overdueBooks,
        returnedBooks,
        renewals,
        reservations,
        violations,
        fines: fines.map((f) => ({
          ...f,
          amount: Number(f.amount),
          paidAmount: Number(f.paidAmount),
          remainingAmount: Math.max(
            0,
            Number((Number(f.amount) - Number(f.paidAmount)).toFixed(2)),
          ),
        })),
      },
    };
  }

  async findOneLoan(
    id: string,
    authContext: AuthContext,
    authHeader?: string,
  ) {
    const loan = await this.loanRepository.findOne({
      where: { id: String(id) },
      relations: {
        details: {
          renewalRequests: true,
          violations: {
            fine: true,
          },
        },
        violations: {
          fine: true,
        },
        reservation: true,
      },
    });

    if (!loan) {
      throw new NotFoundException(
        `Không tìm thấy khoản mượn với ID = ${id}.`,
      );
    }

    // Kiểm tra quyền xem chi tiết phiếu mượn
    if (
      !authContext.isStaff &&
      Number(loan.readerId) !== Number(authContext.readerId)
    ) {
      throw new ForbiddenException(
        'Bạn không có quyền xem chi tiết khoản mượn của độc giả khác.',
      );
    }

    // Làm giàu thêm thông tin bản sao từ Catalog Service (không làm hỏng response nếu Catalog tạm gián đoạn)
    const copyMetadataMap = new Map<string, BookCopyInfo>();
    for (const detail of loan.details ?? []) {
      try {
        const copyInfo = await this.catalogClient.getCopyById(
          String(detail.bookCopyId),
          authHeader,
        );
        copyMetadataMap.set(String(detail.bookCopyId), copyInfo);
      } catch {
        // Bỏ qua nếu Catalog Service không phản hồi kịp
      }
    }

    const formatted = this.formatLoanHistoryItem(loan, new Date());

    return {
      data: {
        ...formatted,
        details: formatted.details.map((d) => {
          const copyMeta = copyMetadataMap.get(String(d.bookCopyId));
          return {
            ...d,
            copyBarcode: copyMeta?.barcode ?? copyMeta?.copyCode ?? null,
            currentCatalogCopyStatus: copyMeta?.status ?? null,
          };
        }),
      },
    };
  }

  // =========================================================================
  // 3. CÁC PHƯƠNG THỨC HỖ TRỢ NỘI BỘ (PRIVATE HELPERS)
  // =========================================================================

  private async validateReaderCirculationEligibility(
    readerId: number,
    requestedBooksCount: number,
    now: Date,
    manager: EntityManager = this.dataSource.manager,
  ): Promise<void> {
    // 1. Kiểm tra nợ tiền phạt chưa thanh toán
    const unpaidFinesCount = await manager.count(Fine, {
      where: {
        readerId,
        status: In([FineStatus.UNPAID, FineStatus.PARTIALLY_PAID]),
      },
    });

    if (unpaidFinesCount > 0) {
      throw new UnprocessableEntityException(
        `Độc giả (ID: ${readerId}) đang có ${unpaidFinesCount} khoản tiền phạt chưa thanh toán. Vui lòng hoàn tất thanh toán trước khi mượn sách mới.`,
      );
    }

    // 2. Lấy toàn bộ sách đang mượn của độc giả
    const activeLoanDetails = await manager
      .createQueryBuilder(LoanDetail, 'detail')
      .innerJoin('detail.loan', 'loan')
      .where('loan.readerId = :readerId', { readerId })
      .andWhere('detail.status IN (:...statuses)', {
        statuses: [LoanDetailStatus.BORROWED, LoanDetailStatus.OVERDUE],
      })
      .getMany();

    // 3. Kiểm tra xem có cuốn nào đã quá hạn hay không
    const hasOverdueBooks = activeLoanDetails.some(
      (detail) =>
        detail.status === LoanDetailStatus.OVERDUE ||
        new Date(detail.dueDate) < now,
    );

    if (hasOverdueBooks) {
      throw new UnprocessableEntityException(
        `Độc giả (ID: ${readerId}) đang có sách mượn quá hạn chưa trả. Không thể tạo phiếu mượn mới.`,
      );
    }

    // 4. Kiểm tra tổng số lượng sách mượn tối đa 5 cuốn
    const currentBorrowedCount = activeLoanDetails.length;
    if (
      currentBorrowedCount + requestedBooksCount >
      CIRCULATION_RULES.MAX_ACTIVE_BOOKS_PER_READER
    ) {
      throw new UnprocessableEntityException(
        `Độc giả đang mượn ${currentBorrowedCount} cuốn, yêu cầu mượn thêm ${requestedBooksCount} cuốn sẽ vượt quá giới hạn tối đa ${CIRCULATION_RULES.MAX_ACTIVE_BOOKS_PER_READER} cuốn.`,
      );
    }
  }

  private async fetchReaderProfileSafe(
    readerId: number,
    authHeader?: string,
  ): Promise<Record<string, any>> {
    try {
      await this.readerClient.validateReaderForBorrowing(readerId, authHeader);
      return {
        readerId,
        cardStatus: 'ACTIVE',
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      // Nếu độc giả tồn tại nhưng thẻ bị khóa/hết hạn (400/422), vẫn cho phép tra cứu lịch sử
      if (
        error instanceof BadRequestException ||
        error instanceof UnprocessableEntityException
      ) {
        return {
          readerId,
          cardStatus: 'INACTIVE_OR_RESTRICTED',
          notice: error.message,
        };
      }
      throw error;
    }
  }

  private formatLoanHistoryItem(loan: Loan, now: Date) {
    const details = (loan.details ?? []).map((d) => {
      const isOverdue =
        d.status === LoanDetailStatus.OVERDUE ||
        (d.status === LoanDetailStatus.BORROWED && new Date(d.dueDate) < now);

      return {
        id: d.id,
        bookId: d.bookId,
        bookCopyId: d.bookCopyId,
        dueDate: d.dueDate,
        returnDate: d.returnDate,
        renewalCount: d.renewalCount,
        returnCondition: d.returnCondition,
        status: d.status,
        isOverdue,
        notes: d.notes,
        renewalRequests: d.renewalRequests ?? [],
      };
    });

    const violations = (loan.violations ?? []).map((v) => ({
      id: v.id,
      violationCode: v.violationCode,
      loanDetailId: v.loanDetailId,
      violationType: v.violationType,
      overdueDays: v.overdueDays,
      description: v.description,
      status: v.status,
      recordedAt: v.recordedAt,
      fine: v.fine
        ? {
            id: v.fine.id,
            fineCode: v.fine.fineCode,
            amount: Number(v.fine.amount),
            paidAmount: Number(v.fine.paidAmount),
            remainingAmount: Math.max(
              0,
              Number(
                (Number(v.fine.amount) - Number(v.fine.paidAmount)).toFixed(2),
              ),
            ),
            status: v.fine.status,
            paidAt: v.fine.paidAt,
          }
        : null,
    }));

    return {
      id: loan.id,
      loanCode: loan.loanCode,
      readerId: loan.readerId,
      reservationId: loan.reservationId,
      reservation: loan.reservation ?? null,
      staffId: loan.staffId,
      borrowDate: loan.borrowDate,
      dueDate: loan.dueDate,
      status: loan.status,
      isOverdue:
        loan.status === LoanStatus.OVERDUE ||
        details.some((item) => item.isOverdue),
      notes: loan.notes,
      details,
      violations,
      createdAt: loan.createdAt,
      updatedAt: loan.updatedAt,
    };
  }

  private calculateDefaultDueDate(borrowDate: Date): Date {
    const due = new Date(borrowDate);
    due.setDate(due.getDate() + CIRCULATION_RULES.DEFAULT_LOAN_DAYS);
    return due;
  }

  private generateLoanCode(date: Date): string {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const rand = String(randomInt(100000, 999999));
    return `LN-${yyyy}${mm}${dd}-${rand}`;
  }

  private cleanupExpiredIdempotencyKeys(): void {
    const now = Date.now();
    for (const [key, record] of this.idempotencyCache.entries()) {
      if (record.expiresAt <= now) {
        this.idempotencyCache.delete(key);
      }
    }
  }

  private mapToResponseDto(
    loan: Loan,
    details: LoanDetail[],
  ): LoanResponseDto {
    return {
      id: loan.id,
      loanCode: loan.loanCode,
      readerId: loan.readerId,
      reservationId: loan.reservationId,
      staffId: loan.staffId,
      borrowDate: loan.borrowDate,
      dueDate: loan.dueDate,
      status: loan.status,
      notes: loan.notes,
      details: details.map((d) => ({
        id: d.id,
        bookId: d.bookId,
        bookCopyId: d.bookCopyId,
        dueDate: d.dueDate,
        returnDate: d.returnDate,
        renewalCount: d.renewalCount,
        returnCondition: d.returnCondition,
        status: d.status,
        notes: d.notes,
      })),
      createdAt: loan.createdAt,
    };
  }
}