import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import { RENEWAL_POLICY_CONFIG } from '../../common/constants/circulation.constants.js';
import {
  FineStatus,
  LoanDetailStatus,
  LoanStatus,
  RenewalRequestStatus,
  ReservationStatus,
} from '../../common/enums/circulation.enum.js';
import { ReaderClientService, type ReaderProfile } from '../../integration/reader-client.service.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { Reservation } from '../reservations/entities/reservation.entity.js';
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
    @InjectRepository(Reservation)
    private readonly reservationRepo: Repository<Reservation>,
    @InjectRepository(Fine)
    private readonly fineRepo: Repository<Fine>,
    private readonly readerClient: ReaderClientService,
  ) {}

  async createRenewalRequest(dto: CreateRenewalDto, authHeader?: string, verifiedReader?: ReaderProfile) {
    // 1. Kiểm tra chi tiết khoản mượn và khoản mượn tương ứng
    const detail = await this.loanDetailRepo.findOne({
      where: { id: String(dto.loanDetailId) },
      relations: {
        loan: true,
      },
    });

    if (!detail || !detail.loan) {
      throw new NotFoundException(
        `Không tìm thấy chi tiết khoản mượn với ID = ${dto.loanDetailId}.`,
      );
    }

    // 2. Xác minh độc giả gửi yêu cầu chính là người mượn sách
    if (Number(detail.loan.readerId) !== Number(dto.readerId)) {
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
    const existingPending = await this.renewalRepo.findOne({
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
    const requestedDueDate = new Date(dto.requestedDueDate);
    if (
      Number.isNaN(requestedDueDate.getTime()) ||
      requestedDueDate <= currentDueDate
    ) {
      throw new BadRequestException(
        `Ngày hết hạn mong muốn (${dto.requestedDueDate}) phải lớn hơn ngày hết hạn hiện tại (${currentDueDate.toISOString()}).`,
      );
    }

    // 7. Kiểm tra độc giả có khoản phạt chưa thanh toán hay không
    const unpaidFineCount = await this.fineRepo.count({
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
    // TODO: Nếu nhóm bổ sung thêm trạng thái đặt giữ chỗ trực tiếp bên Catalog Service, cần gọi bổ sung CatalogClientService để đối chiếu.
    const activeOtherReservations = await this.reservationRepo.count({
      where: {
        bookId: detail.bookId,
        readerId: Not(dto.readerId),
        status: In([
          ReservationStatus.PENDING,
          ReservationStatus.READY_FOR_PICKUP,
        ]),
      },
    });
    if (activeOtherReservations > 0) {
      throw new ConflictException(
        `Đầu sách (bookId: ${detail.bookId}) hiện đang có ${activeOtherReservations} độc giả khác đặt trước, không thể gia hạn.`,
      );
    }

    // 9. Áp dụng các quy tắc cấu hình (nếu nhóm đã cấu hình qua biến môi trường)
    // TODO: Nhóm cần thống nhất và cấu hình RENEWAL_ALLOW_OVERDUE, RENEWAL_MAX_COUNT, RENEWAL_MAX_DAYS.
    if (
      RENEWAL_POLICY_CONFIG.ALLOW_RENEW_WHEN_OVERDUE === false &&
      new Date() > currentDueDate
    ) {
      throw new BadRequestException(
        'Sách đã quá hạn trả, theo quy định không được phép gia hạn.',
      );
    }

    if (
      RENEWAL_POLICY_CONFIG.MAX_RENEWALS_PER_ITEM !== null &&
      detail.renewalCount >= RENEWAL_POLICY_CONFIG.MAX_RENEWALS_PER_ITEM
    ) {
      throw new BadRequestException(
        `Chi tiết khoản mượn này đã đạt giới hạn tối đa ${RENEWAL_POLICY_CONFIG.MAX_RENEWALS_PER_ITEM} lần gia hạn.`,
      );
    }

    if (RENEWAL_POLICY_CONFIG.MAX_EXTENSION_DAYS !== null) {
      const requestedExtensionDays = Math.ceil(
        (requestedDueDate.getTime() - currentDueDate.getTime()) /
          (1000 * 60 * 60 * 24),
      );
      if (requestedExtensionDays > RENEWAL_POLICY_CONFIG.MAX_EXTENSION_DAYS) {
        throw new BadRequestException(
          `Số ngày gia hạn yêu cầu (${requestedExtensionDays} ngày) vượt quá mức tối đa ${RENEWAL_POLICY_CONFIG.MAX_EXTENSION_DAYS} ngày cho phép.`,
        );
      }
    }

    // 10. Lưu yêu cầu gia hạn trạng thái PENDING
    const renewalRequest = this.renewalRepo.create({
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

    const saved = await this.renewalRepo.save(renewalRequest);

    return {
      message: 'Gửi yêu cầu gia hạn sách thành công.',
      data: saved,
    };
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
      const activeOtherReservations = await queryRunner.manager.count(
        Reservation,
        {
          where: {
            bookId: detail.bookId,
            readerId: Not(renewal.readerId),
            status: In([
              ReservationStatus.PENDING,
              ReservationStatus.READY_FOR_PICKUP,
            ]),
          },
        },
      );
      if (activeOtherReservations > 0) {
        throw new ConflictException(
          `Đầu sách (bookId: ${detail.bookId}) đã có độc giả khác đặt trước trong lúc chờ duyệt, không thể phê duyệt gia hạn.`,
        );
      }

      // Xác định ngày hết hạn được duyệt (ưu tiên ngày thủ thư chỉ định, mặc định lấy requestedDueDate)
      const finalDueDate = dto.approvedDueDate
        ? new Date(dto.approvedDueDate)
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

      const now = new Date();
      const processorId = dto.processedBy ?? staffIdFromToken ?? null;

      // 1. Cập nhật yêu cầu gia hạn -> APPROVED
      renewal.status = RenewalRequestStatus.APPROVED;
      renewal.approvedDueDate = finalDueDate;
      renewal.processedBy = processorId;
      renewal.processedAt = now;
      await queryRunner.manager.save(RenewalRequest, renewal);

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
    const renewal = await this.renewalRepo.findOne({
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

    const saved = await this.renewalRepo.save(renewal);

    return {
      message: 'Đã từ chối yêu cầu gia hạn.',
      data: saved,
    };
  }
}