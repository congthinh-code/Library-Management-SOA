import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { lockReader } from '../../common/database/reader-lock.js';
import { appendNote, MAX_NOTE_LENGTH } from '../../common/utils/append-note.js';
import {
  FineStatus,
  ViolationStatus,
  ViolationType,
} from '../../common/enums/circulation.enum.js';
import { ReaderClientService } from '../../integration/reader-client.service.js';
import { Fine } from '../fines/entities/fine.entity.js';
import { Violation } from '../fines/entities/violation.entity.js';
import { LoanDetail } from '../loans/entities/loan-detail.entity.js';
import { Loan } from '../loans/entities/loan.entity.js';
import { CreateViolationDto } from './dto/create-violation.dto.js';
import { QueryViolationsDto } from './dto/query-violations.dto.js';
import { UpdateViolationDto } from './dto/update-violation.dto.js';

@Injectable()
export class ViolationsService {
  constructor(
    @InjectRepository(Violation)
    private readonly violationRepo: Repository<Violation>,
    @InjectRepository(Loan)
    private readonly loanRepo: Repository<Loan>,
    @InjectRepository(LoanDetail)
    private readonly loanDetailRepo: Repository<LoanDetail>,
    private readonly readerClient: ReaderClientService,
  ) {}

  async createViolation(dto: CreateViolationDto, authHeader?: string) {
    // 1. Xác thực độc giả tồn tại thông qua Reader Service
    await this.readerClient.validateReaderForBorrowing(
      dto.readerId,
      authHeader,
    );

    let resolvedLoanId: string | null = dto.loanId ? String(dto.loanId) : null;
    let resolvedLoanDetailId: string | null = dto.loanDetailId
      ? String(dto.loanDetailId)
      : null;

    // 2. Nếu truyền loanDetailId -> kiểm tra tồn tại và đối chiếu với readerId, loanId
    if (resolvedLoanDetailId) {
      const detail = await this.loanDetailRepo.findOne({
        where: { id: resolvedLoanDetailId },
        relations: { loan: true },
      });

      if (!detail || !detail.loan) {
        throw new NotFoundException(
          `Không tìm thấy chi tiết khoản mượn với ID = ${resolvedLoanDetailId}.`,
        );
      }

      if (Number(detail.loan.readerId) !== Number(dto.readerId)) {
        throw new BadRequestException(
          `Chi tiết khoản mượn (ID: ${resolvedLoanDetailId}) không thuộc về độc giả ID = ${dto.readerId}.`,
        );
      }

      if (resolvedLoanId && String(detail.loanId) !== resolvedLoanId) {
        throw new BadRequestException(
          `Chi tiết khoản mượn (ID: ${resolvedLoanDetailId}) không thuộc khoản mượn ID = ${resolvedLoanId}.`,
        );
      }

      resolvedLoanId = String(detail.loanId);
    } else if (resolvedLoanId) {
      // 3. Nếu chỉ truyền loanId -> kiểm tra khoản mượn tồn tại và thuộc readerId
      const loan = await this.loanRepo.findOne({
        where: { id: resolvedLoanId },
      });

      if (!loan) {
        throw new NotFoundException(
          `Không tìm thấy khoản mượn với ID = ${resolvedLoanId}.`,
        );
      }

      if (Number(loan.readerId) !== Number(dto.readerId)) {
        throw new BadRequestException(
          `Khoản mượn (ID: ${resolvedLoanId}) không thuộc về độc giả ID = ${dto.readerId}.`,
        );
      }
    }

    // 4. Validate dữ liệu đặc thù theo loại vi phạm
    const overdueDays = dto.overdueDays ?? 0;
    if (dto.violationType === ViolationType.OVERDUE && overdueDays <= 0) {
      throw new BadRequestException(
        'Vi phạm loại OVERDUE (trả sách quá hạn) yêu cầu overdueDays > 0.',
      );
    }

    if (dto.violationType !== ViolationType.OVERDUE && overdueDays > 0) {
      throw new BadRequestException(
        `Vi phạm loại [${dto.violationType}] không được nhập overdueDays > 0.`,
      );
    }

    return this.violationRepo.manager.transaction(async (manager) => {
      // Khóa để hai yêu cầu ghi nhận cùng lúc không tạo biên bản trùng
      await lockReader(manager, dto.readerId);

      // 5. Ngăn chặn tạo vi phạm trùng lặp cho cùng một sự kiện (cùng loanDetailId hoặc loanId + violationType)
      if (resolvedLoanDetailId) {
        const duplicateByDetail = await manager.findOne(Violation, {
          where: {
            loanDetailId: resolvedLoanDetailId,
            violationType: dto.violationType,
            status: In([ViolationStatus.OPEN, ViolationStatus.RESOLVED]),
          },
        });

        if (duplicateByDetail) {
          throw new ConflictException(
            `Đã tồn tại biên bản vi phạm [${dto.violationType}] (Mã: ${duplicateByDetail.violationCode}, ID: ${duplicateByDetail.id}) cho chi tiết khoản mượn ID = ${resolvedLoanDetailId}.`,
          );
        }
      } else if (resolvedLoanId) {
        const duplicateByLoan = await manager.findOne(Violation, {
          where: {
            loanId: resolvedLoanId,
            loanDetailId: IsNull(),
            violationType: dto.violationType,
            status: In([ViolationStatus.OPEN, ViolationStatus.RESOLVED]),
          },
        });

        if (duplicateByLoan) {
          throw new ConflictException(
            `Đã tồn tại biên bản vi phạm [${dto.violationType}] (Mã: ${duplicateByLoan.violationCode}, ID: ${duplicateByLoan.id}) cho khoản mượn ID = ${resolvedLoanId}.`,
          );
        }
      }

      // 6. Lưu bản ghi vi phạm (tách bạch với tiền phạt - không tự ý tính hay tạo Fine ở bước này)
      // TODO: Việc lập khoản phạt (Fine) tương ứng được quản lý riêng tại module Fines theo quy định nhóm thống nhất.
      const recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : new Date();

      const violation = manager.create(Violation, {
        violationCode: this.generateViolationCode(),
        readerId: dto.readerId,
        loanId: resolvedLoanId,
        loanDetailId: resolvedLoanDetailId,
        violationType: dto.violationType,
        overdueDays,
        description: dto.description,
        status: ViolationStatus.OPEN,
        recordedBy: dto.recordedBy ?? null,
        recordedAt,
      });

      const saved = await manager.save(Violation, violation);

      return {
        message: 'Ghi nhận vi phạm thành công.',
        data: saved,
      };
    });
  }

  async findAll(query: QueryViolationsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.violationRepo
      .createQueryBuilder('violation')
      .leftJoinAndSelect('violation.loan', 'loan')
      .leftJoinAndSelect('violation.loanDetail', 'loanDetail')
      .leftJoinAndSelect('violation.fine', 'fine');

    if (query.readerId) {
      qb.andWhere('violation.readerId = :readerId', {
        readerId: query.readerId,
      });
    }

    if (query.loanId) {
      qb.andWhere('violation.loanId = :loanId', {
        loanId: String(query.loanId),
      });
    }

    if (query.loanDetailId) {
      qb.andWhere('violation.loanDetailId = :loanDetailId', {
        loanDetailId: String(query.loanDetailId),
      });
    }

    if (query.violationType) {
      qb.andWhere('violation.violationType = :violationType', {
        violationType: query.violationType,
      });
    }

    if (query.status) {
      qb.andWhere('violation.status = :status', { status: query.status });
    }

    qb.orderBy('violation.recordedAt', 'DESC')
      .addOrderBy('violation.id', 'DESC')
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

  async findByReader(readerId: number, query: QueryViolationsDto) {
    return this.findAll({
      ...query,
      readerId,
    });
  }

  async findOne(id: string) {
    const violation = await this.violationRepo.findOne({
      where: { id: String(id) },
      relations: {
        loan: true,
        loanDetail: true,
        fine: true,
      },
    });

    if (!violation) {
      throw new NotFoundException(
        `Không tìm thấy vi phạm với ID = ${id}.`,
      );
    }

    return {
      data: violation,
    };
  }

  async updateViolation(
    id: string,
    dto: UpdateViolationDto,
    staffIdFromToken?: number,
  ) {
    return this.violationRepo.manager.transaction(async (manager) => {
      const owner = await manager.findOne(Violation, {
        where: { id: String(id) },
        select: { id: true, readerId: true },
      });
      if (owner) {
        await lockReader(manager, owner.readerId);
      }

      const violation = await manager.findOne(Violation, {
        where: { id: String(id) },
        relations: {
          fine: true,
        },
      });

      if (!violation) {
        throw new NotFoundException(
          `Không tìm thấy vi phạm với ID = ${id}.`,
        );
      }

      if (
        dto.description === undefined &&
        dto.status === undefined &&
        dto.overdueDays === undefined &&
        dto.recordedBy === undefined
      ) {
        throw new BadRequestException(
          'Cần cung cấp ít nhất một trường cần cập nhật (description, status, overdueDays, recordedBy).',
        );
      }

      if (dto.overdueDays !== undefined) {
        if (
          violation.violationType !== ViolationType.OVERDUE &&
          dto.overdueDays > 0
        ) {
          throw new BadRequestException(
            `Không thể cập nhật overdueDays > 0 cho vi phạm loại [${violation.violationType}].`,
          );
        }
        violation.overdueDays = dto.overdueDays;
      }

      if (dto.description !== undefined) {
        violation.description = dto.description;
      }

      if (dto.status !== undefined) {
        // TODO: Nhóm có thể bổ sung ràng buộc nếu không cho phép mở lại vi phạm đã RESOLVED/WAIVED
        violation.status = dto.status;
      }

      if (dto.recordedBy !== undefined) {
        violation.recordedBy = dto.recordedBy;
      }

      const saved = await manager.save(Violation, violation);

      // Miễn vi phạm thì miễn luôn phần tiền phạt chưa nộp. Khoản đã nộp đủ giữ nguyên.
      const { fine } = violation;
      if (
        dto.status === ViolationStatus.WAIVED &&
        fine &&
        [FineStatus.UNPAID, FineStatus.PARTIALLY_PAID].includes(fine.status)
      ) {
        fine.status = FineStatus.WAIVED;
        fine.collectedBy = staffIdFromToken ?? null;
        const note = `Miễn theo vi phạm ${violation.violationCode}`;
        // Không để ghi chú đã đầy chặn việc miễn phạt
        if ((fine.notes?.length ?? 0) + note.length + 3 <= MAX_NOTE_LENGTH) {
          fine.notes = appendNote(fine.notes, note);
        }
        await manager.save(Fine, fine);
      }

      return {
        message: 'Cập nhật thông tin vi phạm thành công.',
        data: saved,
      };
    });
  }

  private generateViolationCode(): string {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `VIO-${datePart}-${randomPart}`;
  }
}