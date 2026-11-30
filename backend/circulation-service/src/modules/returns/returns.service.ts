import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Not, Repository } from 'typeorm';
import { CIRCULATION_RULES } from '../../common/constants/circulation.constants.js';
import {
  FineStatus,
  LoanDetailStatus,
  LoanStatus,
  ReturnCondition,
  ViolationStatus,
  ViolationType,
} from '../../common/enums/circulation.enum.js';
import { CatalogClientService } from '../../integration/catalog-client.service.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { CreateReturnDto } from './dto/create-return.dto.js';
import { QueryReturnsDto } from './dto/query-returns.dto.js';

@Injectable()
export class ReturnsService {
  private readonly logger = new Logger(ReturnsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Loan)
    private readonly loanRepo: Repository<Loan>,
    @InjectRepository(LoanDetail)
    private readonly loanDetailRepo: Repository<LoanDetail>,
    private readonly catalogClient: CatalogClientService,
  ) {}

  async returnBooks(dto: CreateReturnDto, authHeader?: string) {
    // 1. Chống trùng lặp bookCopyId trong cùng 1 request trả
    const copyIds = dto.items.map((item) => String(item.bookCopyId));
    if (new Set(copyIds).size !== copyIds.length) {
      throw new BadRequestException(
        'Danh sách trả chứa bản sao sách (bookCopyId) bị trùng lặp.',
      );
    }

    // 2. Kiểm tra phiếu mượn tồn tại
    const loan = await this.loanRepo.findOne({
      where: { id: String(dto.loanId) },
      relations: {
        details: true,
        }
    });

    if (!loan) {
      throw new NotFoundException(
        `Không tìm thấy khoản mượn với ID = ${dto.loanId}.`,
      );
    }

    // 3. Đối chiếu từng bản sao với Catalog Service & chi tiết khoản mượn
    const matchedItems: Array<{
      detail: LoanDetail;
      condition: ReturnCondition;
      notes?: string;
      targetCatalogStatus: 'AVAILABLE' | 'DAMAGED' | 'LOST';
    }> = [];

    for (const item of dto.items) {
      const targetCopyId = String(item.bookCopyId);

      // Xác minh bản sao tồn tại bên Catalog Service
      const catalogCopy = await this.catalogClient.getCopyById(
        targetCopyId,
        authHeader,
      );

      // Tìm chi tiết khoản mượn tương ứng
      const detail = loan.details.find(
        (d) => String(d.bookCopyId) === targetCopyId,
      );

      if (!detail) {
        throw new BadRequestException(
          `Bản sao sách (ID: ${targetCopyId}) không thuộc khoản mượn ${loan.loanCode} (ID: ${loan.id}).`,
        );
      }

      // Chặn trả lại sách đã trả hoặc đã báo mất trước đó
      if (
        detail.status === LoanDetailStatus.RETURNED ||
        detail.status === LoanDetailStatus.LOST ||
        detail.returnDate !== null
      ) {
        throw new ConflictException(
          `Bản sao sách (ID: ${targetCopyId}) đã được xử lý trả trước đó (trạng thái: ${detail.status}).`,
        );
      }

      // Kiểm tra trạng thái hiện tại ở cả Circulation và Catalog
      const allowedDetailStatuses = [
        LoanDetailStatus.BORROWED,
        LoanDetailStatus.OVERDUE,
      ];
      if (!allowedDetailStatuses.includes(detail.status)) {
        throw new ConflictException(
          `Chi tiết khoản mượn của bản sao (ID: ${targetCopyId}) đang ở trạng thái [${detail.status}], không thể trả.`,
        );
      }

      if ((catalogCopy.status || '').toUpperCase() !== 'BORROWED') {
        throw new ConflictException(
          `Bản sao sách (ID: ${targetCopyId}) trên Catalog Service đang ở trạng thái [${catalogCopy.status}], chưa được ghi nhận đang mượn.`,
        );
      }

      const condition = item.condition ?? ReturnCondition.GOOD;
      let targetCatalogStatus: 'AVAILABLE' | 'DAMAGED' | 'LOST' = 'AVAILABLE';
      if (condition === ReturnCondition.DAMAGED) {
        targetCatalogStatus = 'DAMAGED';
      } else if (condition === ReturnCondition.LOST) {
        targetCatalogStatus = 'LOST';
      }

      matchedItems.push({
        detail,
        condition,
        notes: item.notes,
        targetCatalogStatus,
      });
    }

    // 4. Thực thi cập nhật Circulation DB trong Transaction
    const returnTimestamp = new Date();
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    const createdViolations: Violation[] = [];
    const createdFines: Fine[] = [];
    const updatedDetails: LoanDetail[] = [];

    try {
      for (const entry of matchedItems) {
        const { detail, condition, notes } = entry;

        detail.returnDate = returnTimestamp;
        detail.returnCondition = condition;
        detail.status =
          condition === ReturnCondition.LOST
            ? LoanDetailStatus.LOST
            : LoanDetailStatus.RETURNED;
        if (notes) {
          detail.notes = notes;
        }

        const savedDetail = await queryRunner.manager.save(LoanDetail, detail);
        updatedDetails.push(savedDetail);

        // 5. Kiểm tra phát sinh vi phạm quá hạn
        const overdueDays = this.calculateOverdueDays(
          detail.dueDate,
          returnTimestamp,
        );

        if (overdueDays > 0) {
          const overdueViolation = queryRunner.manager.create(Violation, {
            violationCode: this.generateCode('VIO'),
            readerId: loan.readerId,
            loanId: loan.id,
            loanDetailId: detail.id,
            violationType: ViolationType.OVERDUE,
            overdueDays,
            description: `Trả sách quá hạn ${overdueDays} ngày (bản sao ID: ${detail.bookCopyId}, phiếu ${loan.loanCode}).`,
            status: ViolationStatus.OPEN,
            recordedBy: dto.staffId ?? null,
            recordedAt: returnTimestamp,
          });
          const savedOverdueViolation = await queryRunner.manager.save(
            Violation,
            overdueViolation,
          );
          createdViolations.push(savedOverdueViolation);

          const fineAmount =
            overdueDays * CIRCULATION_RULES.OVERDUE_FINE_PER_DAY;
          const overdueFine = queryRunner.manager.create(Fine, {
            fineCode: this.generateCode('FIN'),
            violationId: savedOverdueViolation.id,
            readerId: loan.readerId,
            amount: fineAmount.toFixed(2),
            paidAmount: '0.00',
            status: FineStatus.UNPAID,
            notes: `Phạt quá hạn ${overdueDays} ngày (${CIRCULATION_RULES.OVERDUE_FINE_PER_DAY} VNĐ/ngày).`,
          });
          const savedOverdueFine = await queryRunner.manager.save(
            Fine,
            overdueFine,
          );
          createdFines.push(savedOverdueFine);
        }

        // 6. Kiểm tra phát sinh vi phạm hư hỏng hoặc mất sách
        if (
          condition === ReturnCondition.DAMAGED ||
          condition === ReturnCondition.LOST
        ) {
          const isLost = condition === ReturnCondition.LOST;
          const conditionViolation = queryRunner.manager.create(Violation, {
            violationCode: this.generateCode('VIO'),
            readerId: loan.readerId,
            loanId: loan.id,
            loanDetailId: detail.id,
            violationType: isLost
              ? ViolationType.LOST_BOOK
              : ViolationType.DAMAGED_BOOK,
            overdueDays: 0,
            description: isLost
              ? `Làm mất sách (bản sao ID: ${detail.bookCopyId}, phiếu ${loan.loanCode}).`
              : `Làm hư hỏng sách khi trả (bản sao ID: ${detail.bookCopyId}, phiếu ${loan.loanCode}).`,
            status: ViolationStatus.OPEN,
            recordedBy: dto.staffId ?? null,
            recordedAt: returnTimestamp,
          });
          const savedConditionViolation = await queryRunner.manager.save(
            Violation,
            conditionViolation,
          );
          createdViolations.push(savedConditionViolation);

          const penaltyAmount = isLost
            ? CIRCULATION_RULES.LOST_BOOK_DEFAULT_FINE
            : CIRCULATION_RULES.DAMAGED_BOOK_DEFAULT_FINE;
          const conditionFine = queryRunner.manager.create(Fine, {
            fineCode: this.generateCode('FIN'),
            violationId: savedConditionViolation.id,
            readerId: loan.readerId,
            amount: penaltyAmount.toFixed(2),
            paidAmount: '0.00',
            status: FineStatus.UNPAID,
            notes: isLost
              ? 'Bồi thường làm mất sách.'
              : 'Phạt làm hư hỏng sách.',
          });
          const savedConditionFine = await queryRunner.manager.save(
            Fine,
            conditionFine,
          );
          createdFines.push(savedConditionFine);
        }
      }

      // 7. Cập nhật trạng thái tổng của phiếu mượn (Loan)
      const allDetails = await queryRunner.manager.find(LoanDetail, {
        where: { loanId: loan.id },
      });

      const isAllCompleted = allDetails.every(
        (d) =>
          d.status === LoanDetailStatus.RETURNED ||
          d.status === LoanDetailStatus.LOST,
      );

      loan.status = isAllCompleted
        ? LoanStatus.RETURNED
        : LoanStatus.PARTIALLY_RETURNED;

      if (dto.notes) {
        loan.notes = loan.notes ? `${loan.notes} | Trả sách: ${dto.notes}` : dto.notes;
      }
      await queryRunner.manager.save(Loan, loan);

      // 8. Đồng bộ trạng thái bản sao sang Catalog Service trước khi commit
      // Nếu Catalog Service lỗi, toàn bộ transaction sẽ rollback để đảm bảo nhất quán dữ liệu
      const updatedCatalogCopies: string[] = [];
      try {
        for (const entry of matchedItems) {
          await this.catalogClient.updateCopyStatus(
            String(entry.detail.bookCopyId),
            entry.targetCatalogStatus,
            authHeader,
          );
          updatedCatalogCopies.push(String(entry.detail.bookCopyId));
        }
      } catch (catalogError) {
        // Bù trừ các bản sao đã lỡ cập nhật trước đó trong vòng lặp (nếu có)
        for (const rolledBackCopyId of updatedCatalogCopies) {
          try {
            await this.catalogClient.updateCopyStatus(
              rolledBackCopyId,
              'BORROWED',
              authHeader,
            );
          } catch (compensateErr) {
            this.logger.error(
              `Lỗi bù trừ trạng thái BORROWED cho bookCopyId=${rolledBackCopyId}`,
              compensateErr,
            );
          }
        }
        throw catalogError;
      }

      await queryRunner.commitTransaction();

      return {
        message: 'Trả sách thành công.',
        data: {
          loanId: loan.id,
          loanCode: loan.loanCode,
          readerId: loan.readerId,
          loanStatus: loan.status,
          returnDate: returnTimestamp,
          returnedItems: updatedDetails.map((d) => ({
            returnId: d.id,
            loanDetailId: d.id,
            bookId: d.bookId,
            bookCopyId: d.bookCopyId,
            dueDate: d.dueDate,
            returnDate: d.returnDate,
            returnCondition: d.returnCondition,
            status: d.status,
          })),
          violations: createdViolations.map((v) => ({
            id: v.id,
            violationCode: v.violationCode,
            violationType: v.violationType,
            overdueDays: v.overdueDays,
            description: v.description,
            status: v.status,
          })),
          fines: createdFines.map((f) => ({
            id: f.id,
            fineCode: f.fineCode,
            violationId: f.violationId,
            amount: Number(f.amount),
            status: f.status,
          })),
        },
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findAllReturns(query: QueryReturnsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.loanDetailRepo
      .createQueryBuilder('detail')
      .innerJoinAndSelect('detail.loan', 'loan')
      .leftJoinAndSelect('detail.violations', 'violations')
      .where('detail.returnDate IS NOT NULL');

    if (query.loanId) {
      qb.andWhere('detail.loanId = :loanId', { loanId: String(query.loanId) });
    }

    if (query.readerId) {
      qb.andWhere('loan.readerId = :readerId', { readerId: query.readerId });
    }

    if (query.condition) {
      qb.andWhere('detail.returnCondition = :condition', {
        condition: query.condition,
      });
    }

    qb.orderBy('detail.returnDate', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items.map((d) => ({
        returnId: d.id,
        loanId: d.loanId,
        loanCode: d.loan?.loanCode,
        readerId: d.loan?.readerId,
        bookId: d.bookId,
        bookCopyId: d.bookCopyId,
        borrowDate: d.loan?.borrowDate,
        dueDate: d.dueDate,
        returnDate: d.returnDate,
        returnCondition: d.returnCondition,
        status: d.status,
        violations: d.violations ?? [],
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOneReturn(id: string) {
    const detail = await this.loanDetailRepo.findOne({
      where: { id: String(id), returnDate: Not(IsNull()) },
      relations: {
        loan: true,
        violations: {
            fine: true,
        },
        }
    });

    if (!detail) {
      throw new NotFoundException(
        `Không tìm thấy lượt trả sách với ID = ${id}.`,
      );
    }

    return {
      data: {
        returnId: detail.id,
        loanId: detail.loanId,
        loanCode: detail.loan?.loanCode,
        loanStatus: detail.loan?.status,
        readerId: detail.loan?.readerId,
        staffId: detail.loan?.staffId,
        bookId: detail.bookId,
        bookCopyId: detail.bookCopyId,
        borrowDate: detail.loan?.borrowDate,
        dueDate: detail.dueDate,
        returnDate: detail.returnDate,
        returnCondition: detail.returnCondition,
        status: detail.status,
        notes: detail.notes,
        violations: (detail.violations ?? []).map((v) => ({
          id: v.id,
          violationCode: v.violationCode,
          violationType: v.violationType,
          overdueDays: v.overdueDays,
          description: v.description,
          status: v.status,
          fine: v.fine
            ? {
                id: v.fine.id,
                fineCode: v.fine.fineCode,
                amount: Number(v.fine.amount),
                paidAmount: Number(v.fine.paidAmount),
                status: v.fine.status,
              }
            : null,
        })),
      },
    };
  }

  private calculateOverdueDays(dueDate: Date, returnDate: Date): number {
    const due = new Date(dueDate).getTime();
    const returned = new Date(returnDate).getTime();
    if (returned <= due) {
      return 0;
    }
    const diffMs = returned - due;
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  }

  private generateCode(prefix: string): string {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `${prefix}-${datePart}-${randomPart}`;
  }
}