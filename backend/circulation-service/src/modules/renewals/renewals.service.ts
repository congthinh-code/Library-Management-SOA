import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import {
  CIRCULATION_RULES,
  RENEWAL_POLICY_CONFIG,
} from '../../common/constants/circulation.constants.js';
import { lockReader } from '../../common/database/reader-lock.js';
import {
  calculateOverdueDays,
  formatVietnamDate,
  latestRenewalDueDate,
  parseDueDate,
} from '../../common/utils/circulation-date.js';
import {
  FineStatus,
  LoanDetailStatus,
  LoanStatus,
  RenewalRequestStatus,
  ViolationStatus,
  ViolationType,
} from '../../common/enums/circulation.enum.js';
import { ReaderClientService, type ReaderProfile } from '../../integration/reader-client.service.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { ReservationQueueService } from '../reservations/reservation-queue.service.js';
import { ApproveRenewalDto } from './dto/approve-renewal.dto.js';
import { CreateRenewalDto } from './dto/create-renewal.dto.js';
import { QueryRenewalsDto } from './dto/query-renewals.dto.js';
import { RejectRenewalDto } from './dto/reject-renewal.dto.js';
import { RenewalRequest } from './entities/renewal-request.entity.js';

@Injectable()
export class RenewalsService {
  private readonly logger = new Logger(RenewalsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(RenewalRequest)
    private readonly renewalRepo: Repository<RenewalRequest>,
    @InjectRepository(LoanDetail)
    private readonly loanDetailRepo: Repository<LoanDetail>,
    @InjectRepository(Fine)
    private readonly fineRepo: Repository<Fine>,
    private readonly readerClient: ReaderClientService,
    private readonly reservationQueue: ReservationQueueService,
  ) {}

  async createRenewalRequest(dto: CreateRenewalDto, authHeader?: string, verifiedReader?: ReaderProfile) {
    // 1. Kiểm tra chi tiết khoản mượn và khoản mượn tương ứng
    const requestedDetail = await this.loanDetailRepo.findOne({
      where: { id: String(dto.loanDetailId) },
      relations: {
        loan: true,
      },
    });

    if (!requestedDetail || !requestedDetail.loan) {
      throw new NotFoundException(
        `Không tìm thấy chi tiết khoản mượn với ID = ${dto.loanDetailId}.`,
      );
    }

    // 2. Xác minh độc giả gửi yêu cầu chính là người mượn sách
    if (Number(requestedDetail.loan.readerId) !== Number(dto.readerId)) {
      throw new ForbiddenException(
        `Chi tiết khoản mượn (ID: ${dto.loanDetailId}) không thuộc về độc giả ID = ${dto.readerId}.`,
      );
    }

    // 3. Kiểm tra thẻ độc giả bên Reader Service còn hoạt động
    await this.readerClient.validateReaderForBorrowing(
      dto.readerId,
      authHeader,
      verifiedReader,
    );

    return this.dataSource.transaction(async (manager) => {
      // Khóa rồi đọc lại, vì sách có thể vừa được trả hoặc vừa có yêu cầu khác
      await lockReader(manager, dto.readerId);
      const detail = await manager.findOneByOrFail(LoanDetail, {
        id: requestedDetail.id,
      });

      // 4. Không cho phép gia hạn sách đã trả hoặc đã báo mất
      if (
        detail.status === LoanDetailStatus.RETURNED ||
        detail.status === LoanDetailStatus.LOST ||
        detail.returnDate !== null
      ) {
        throw new ConflictException(
          `Sách trong chi tiết khoản mượn (ID: ${dto.loanDetailId}) đã được trả hoặc kết thúc mượn (trạng thái: ${detail.status}), không thể gia hạn.`,
        );
      }

      // 5. Không tạo trùng yêu cầu gia hạn khi đang có yêu cầu PENDING cho cùng chi tiết mượn
      const existingPending = await manager.findOne(RenewalRequest, {
        where: {
          loanDetailId: detail.id,
          status: RenewalRequestStatus.PENDING,
        },
      });
      if (existingPending) {
        throw new ConflictException(
          `Chi tiết khoản mượn (ID: ${detail.id}) đã có yêu cầu gia hạn đang chờ duyệt (ID: ${existingPending.id}).`,
        );
      }

      // 6. Kiểm tra ngày gia hạn mong muốn phải lớn hơn hạn trả hiện tại
      const currentDueDate = new Date(detail.dueDate);
      const requestedDueDate = parseDueDate(dto.requestedDueDate);
      if (
        Number.isNaN(requestedDueDate.getTime()) ||
        requestedDueDate <= currentDueDate
      ) {
        throw new BadRequestException(
          `Ngày hết hạn mong muốn (${dto.requestedDueDate}) phải lớn hơn ngày hết hạn hiện tại (${currentDueDate.toISOString()}).`,
        );
      }

      // 7. Kiểm tra độc giả có khoản phạt chưa thanh toán hay không
      const unpaidFineCount = await manager.count(Fine, {
        where: {
          readerId: dto.readerId,
          status: In([FineStatus.UNPAID, FineStatus.PARTIALLY_PAID]),
        },
      });
      if (unpaidFineCount > 0) {
        throw new BadRequestException(
          `Độc giả (ID: ${dto.readerId}) đang có ${unpaidFineCount} khoản phạt chưa thanh toán hoàn tất, không thể gửi yêu cầu gia hạn.`,
        );
      }

      // 8. Kiểm tra đầu sách có đang được độc giả khác đặt trước hay không (trong bảng circulation.reservations)
      // Chỉ chặn khi sách trên kệ không đủ cho những người đang chờ.
      const waitingReaders = await this.reservationQueue.countWaitingWithoutCopy(
        manager, detail.bookId, dto.readerId, authHeader,
      );
      if (waitingReaders > 0) {
        throw new ConflictException(
          `Đầu sách (bookId: ${detail.bookId}) hiện đang có ${waitingReaders} độc giả khác đang chờ mượn, không thể gia hạn.`,
        );
      }

      // 9. Áp dụng chính sách gia hạn (quá hạn, số lần, số ngày)
      this.assertRenewalPolicy(detail, requestedDueDate, new Date());

      // 10. Lưu yêu cầu gia hạn trạng thái PENDING
      const renewalRequest = manager.create(RenewalRequest, {
        loanDetailId: detail.id,
        readerId: dto.readerId,
        previousDueDate: currentDueDate,
        requestedDueDate,
        approvedDueDate: null,
        reason: dto.reason ?? null,
        status: RenewalRequestStatus.PENDING,
        processedBy: null,
        processedAt: null,
        rejectReason: null,
      });

      const saved = await manager.save(RenewalRequest, renewalRequest);

      return {
        message: 'Gửi yêu cầu gia hạn sách thành công.',
        data: saved,
      };
    });
  }

  async findAll(query: QueryRenewalsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.renewalRepo
      .createQueryBuilder('renewal')
      .leftJoinAndSelect('renewal.loanDetail', 'loanDetail')
      .leftJoinAndSelect('loanDetail.loan', 'loan');

    if (query.status) {
      qb.andWhere('renewal.status = :status', { status: query.status });
    }

    if (query.readerId) {
      qb.andWhere('renewal.readerId = :readerId', {
        readerId: query.readerId,
      });
    }

    if (query.loanDetailId) {
      qb.andWhere('renewal.loanDetailId = :loanDetailId', {
        loanDetailId: String(query.loanDetailId),
      });
    }

    qb.orderBy('renewal.createdAt', 'DESC').skip(skip).take(limit);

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

  async findByReader(readerId: number, query: QueryRenewalsDto) {
    return this.findAll({
      ...query,
      readerId,
    });
  }

  async findOne(id: string) {
    const renewal = await this.renewalRepo.findOne({
      where: { id: String(id) },
      relations: {
        loanDetail: {
            loan: true,
        },
}
    });

    if (!renewal) {
      throw new NotFoundException(
        `Không tìm thấy yêu cầu gia hạn với ID = ${id}.`,
      );
    }

    return {
      data: renewal,
    };
  }

  async approveRenewal(
    id: string,
    dto: ApproveRenewalDto,
    staffIdFromToken?: number,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const owner = await queryRunner.manager.findOne(RenewalRequest, {
        where: { id: String(id) },
        select: { id: true, readerId: true },
      });
      if (owner) {
        await lockReader(queryRunner.manager, owner.readerId);
      }

      const renewal = await queryRunner.manager.findOne(RenewalRequest, {
        where: { id: String(id) },
        relations: {
            loanDetail: {
                loan: true,
            },
}
      });

      if (!renewal) {
        throw new NotFoundException(
          `Không tìm thấy yêu cầu gia hạn với ID = ${id}.`,
        );
      }

      // Chỉ cho phép xử lý yêu cầu đang PENDING
      if (renewal.status !== RenewalRequestStatus.PENDING) {
        throw new ConflictException(
          `Yêu cầu gia hạn (ID: ${id}) đã được xử lý trước đó với trạng thái [${renewal.status}].`,
        );
      }

      const detail = renewal.loanDetail;
      if (!detail || !detail.loan) {
        throw new NotFoundException(
          `Không tìm thấy chi tiết khoản mượn liên kết với yêu cầu gia hạn ID = ${id}.`,
        );
      }

      // Kiểm tra lại sách chưa bị trả trong lúc chờ duyệt
      if (
        detail.status === LoanDetailStatus.RETURNED ||
        detail.status === LoanDetailStatus.LOST ||
        detail.returnDate !== null
      ) {
        throw new ConflictException(
          `Sách trong chi tiết khoản mượn (ID: ${detail.id}) đã được trả, không thể phê duyệt gia hạn.`,
        );
      }

      // Kiểm tra lại xem có độc giả khác vừa đặt trước cuốn sách này không
      const waitingReaders = await this.reservationQueue.countWaitingWithoutCopy(
        queryRunner.manager, detail.bookId, renewal.readerId,
      );
      if (waitingReaders > 0) {
        throw new ConflictException(
          `Đầu sách (bookId: ${detail.bookId}) đã có độc giả khác chờ mượn trong lúc chờ duyệt, không thể phê duyệt gia hạn.`,
        );
      }

      // Xác định ngày hết hạn được duyệt (ưu tiên ngày thủ thư chỉ định, mặc định lấy requestedDueDate)
      const finalDueDate = dto.approvedDueDate
        ? parseDueDate(dto.approvedDueDate)
        : renewal.requestedDueDate
          ? new Date(renewal.requestedDueDate)
          : null;

      if (!finalDueDate || Number.isNaN(finalDueDate.getTime())) {
        throw new BadRequestException(
          'Không xác định được ngày hết hạn mới hợp lệ để phê duyệt.',
        );
      }

      if (finalDueDate <= new Date(detail.dueDate)) {
        throw new BadRequestException(
          `Ngày hết hạn phê duyệt (${finalDueDate.toISOString()}) phải lớn hơn hạn trả hiện tại (${new Date(detail.dueDate).toISOString()}).`,
        );
      }

      // Áp dụng lại chính sách, vì thủ thư có thể chọn ngày khác và thời điểm duyệt đã khác
      const now = new Date();
      this.assertRenewalPolicy(detail, finalDueDate, now);

      const processorId = dto.processedBy ?? staffIdFromToken ?? null;

      // 1. Cập nhật yêu cầu gia hạn -> APPROVED
      renewal.status = RenewalRequestStatus.APPROVED;
      renewal.approvedDueDate = finalDueDate;
      renewal.processedBy = processorId;
      renewal.processedAt = now;
      await queryRunner.manager.save(RenewalRequest, renewal);

      // Lập phạt cho những ngày đã trễ trước khi hạn trả bị thay bằng hạn mới
      const lateFine = await this.chargeLateDays(
        queryRunner.manager,
        detail,
        now,
        processorId,
      );

      // 2. Cập nhật chi tiết khoản mượn (due_date mới, tăng renewal_count, đưa OVERDUE về BORROWED nếu có)
      detail.dueDate = finalDueDate;
      detail.renewalCount = (detail.renewalCount ?? 0) + 1;
      if (detail.status === LoanDetailStatus.OVERDUE) {
        detail.status = LoanDetailStatus.BORROWED;
      }
      await queryRunner.manager.save(LoanDetail, detail);

      // 3. Đồng bộ due_date trên bảng loans (lấy due_date lớn nhất của các chi tiết mượn trong phiếu)
      const allLoanDetails = await queryRunner.manager.find(LoanDetail, {
        where: { loanId: detail.loan.id },
      });
      const maxDueDate = allLoanDetails.reduce(
        (max, item) =>
          new Date(item.dueDate) > max ? new Date(item.dueDate) : max,
        new Date(detail.loan.dueDate),
      );
      detail.loan.dueDate = maxDueDate;
      if (detail.loan.status === LoanStatus.OVERDUE) {
        detail.loan.status = LoanStatus.BORROWED;
      }
      await queryRunner.manager.save(Loan, detail.loan);

      await queryRunner.commitTransaction();

      return {
        message: 'Phê duyệt yêu cầu gia hạn thành công.',
        data: {
          renewalId: renewal.id,
          loanDetailId: detail.id,
          loanId: detail.loan.id,
          readerId: renewal.readerId,
          previousDueDate: renewal.previousDueDate,
          approvedDueDate: renewal.approvedDueDate,
          renewalCount: detail.renewalCount,
          status: renewal.status,
          processedBy: renewal.processedBy,
          processedAt: renewal.processedAt,
          lateFine,
        },
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async rejectRenewal(
    id: string,
    dto: RejectRenewalDto,
    staffIdFromToken?: number,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const owner = await manager.findOne(RenewalRequest, {
        where: { id: String(id) },
        select: { id: true, readerId: true },
      });
      if (owner) {
        await lockReader(manager, owner.readerId);
      }

      const renewal = await manager.findOne(RenewalRequest, {
        where: { id: String(id) },
      });

      if (!renewal) {
        throw new NotFoundException(
          `Không tìm thấy yêu cầu gia hạn với ID = ${id}.`,
        );
      }

      if (renewal.status !== RenewalRequestStatus.PENDING) {
        throw new ConflictException(
          `Yêu cầu gia hạn (ID: ${id}) đã được xử lý trước đó với trạng thái [${renewal.status}].`,
        );
      }

      renewal.status = RenewalRequestStatus.REJECTED;
      renewal.rejectReason = dto.rejectReason;
      renewal.processedBy = dto.processedBy ?? staffIdFromToken ?? null;
      renewal.processedAt = new Date();

      const saved = await manager.save(RenewalRequest, renewal);

      return {
        message: 'Đã từ chối yêu cầu gia hạn.',
        data: saved,
      };
    });
  }

  private assertRenewalPolicy(
    detail: LoanDetail,
    newDueDate: Date,
    now: Date,
  ): void {
    const currentDueDate = new Date(detail.dueDate);
    const maxCount = RENEWAL_POLICY_CONFIG.MAX_RENEWALS_PER_ITEM;
    const maxDays = RENEWAL_POLICY_CONFIG.MAX_EXTENSION_DAYS;

    if (
      now > currentDueDate &&
      !RENEWAL_POLICY_CONFIG.ALLOW_RENEW_WHEN_OVERDUE
    ) {
      throw new BadRequestException(
        'Sách đã quá hạn trả, theo quy định không được phép gia hạn.',
      );
    }

    if (detail.renewalCount >= maxCount) {
      throw new BadRequestException(
        `Cuốn sách này đã được gia hạn ${detail.renewalCount} lần, tối đa là ${maxCount} lần.`,
      );
    }

    if (newDueDate <= now) {
      throw new BadRequestException('Hạn trả mới phải sau thời điểm hiện tại.');
    }

    const latest = latestRenewalDueDate(currentDueDate, now, maxDays);
    if (newDueDate > latest) {
      throw new BadRequestException(
        `Chỉ được gia hạn tối đa ${maxDays} ngày, muộn nhất đến hết ngày ${formatVietnamDate(latest)}.`,
      );
    }
  }

  private async chargeLateDays(
    manager: EntityManager,
    detail: LoanDetail,
    now: Date,
    staffId: number | null,
  ) {
    const overdueDays = calculateOverdueDays(detail.dueDate, now);
    if (overdueDays === 0) {
      return null;
    }

    const violation = await manager.save(
      Violation,
      manager.create(Violation, {
        violationCode: this.generateCode('VIO'),
        readerId: detail.loan.readerId,
        loanId: detail.loan.id,
        loanDetailId: detail.id,
        violationType: ViolationType.OVERDUE,
        overdueDays,
        description: `Quá hạn ${overdueDays} ngày trước khi được gia hạn (bản sao ID: ${detail.bookCopyId}, phiếu ${detail.loan.loanCode}).`,
        status: ViolationStatus.OPEN,
        recordedBy: staffId,
        recordedAt: now,
      }),
    );

    const amount = overdueDays * CIRCULATION_RULES.OVERDUE_FINE_PER_DAY;
    const fine = await manager.save(
      Fine,
      manager.create(Fine, {
        fineCode: this.generateCode('FIN'),
        violationId: violation.id,
        readerId: detail.loan.readerId,
        amount: amount.toFixed(2),
        paidAmount: '0.00',
        status: FineStatus.UNPAID,
        notes: `Phạt quá hạn ${overdueDays} ngày trước khi gia hạn (${CIRCULATION_RULES.OVERDUE_FINE_PER_DAY} VNĐ/ngày).`,
      }),
    );

    return { fineId: fine.id, fineCode: fine.fineCode, overdueDays, amount };
  }

  private generateCode(prefix: string): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `${prefix}-${datePart}-${randomPart}`;
  }
}
