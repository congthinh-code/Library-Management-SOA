import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { lockReader } from '../../common/database/reader-lock.js';
import { appendNote } from '../../common/utils/append-note.js';
import {
  FineStatus,
  PaymentMethod,
  ViolationStatus,
} from '../../common/enums/circulation.enum.js';
import { CreateFineDto } from './dto/create-fine.dto.js';
import { QueryFinesDto } from './dto/query-fines.dto.js';
import { UpdateFinePaymentDto } from './dto/update-fine-payment.dto.js';
import { Fine } from './entities/fine.entity.js';
import { Violation } from './entities/violation.entity.js';

@Injectable()
export class FinesService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Fine)
    private readonly fineRepo: Repository<Fine>,
    @InjectRepository(Violation)
    private readonly violationRepo: Repository<Violation>,
  ) {}

  async createFine(dto: CreateFineDto, staffIdFromToken?: number) {
    const targetViolationId = String(dto.violationId);

    // 1. Kiểm tra vi phạm liên quan có tồn tại hay không
    const violation = await this.violationRepo.findOne({
      where: { id: targetViolationId },
      relations: { fine: true },
    });

    if (!violation) {
      throw new NotFoundException(
        `Không tìm thấy biên bản vi phạm với ID = ${targetViolationId}.`,
      );
    }

    // 2. Không tạo khoản phạt cho vi phạm đã được miễn giảm (WAIVED)
    if (violation.status === ViolationStatus.WAIVED) {
      throw new ConflictException(
        `Biên bản vi phạm (ID: ${targetViolationId}) đã được miễn giảm (WAIVED), không thể lập khoản phạt.`,
      );
    }

    // 3. Ngăn chặn tạo nhiều khoản phạt trùng lặp cho cùng 1 vi phạm
    if (violation.fine) {
      throw new ConflictException(
        `Biên bản vi phạm (ID: ${targetViolationId}) đã có khoản phạt (Mã: ${violation.fine.fineCode}, ID: ${violation.fine.id}).`,
      );
    }

    const existingFine = await this.fineRepo.findOne({
      where: { violationId: targetViolationId },
    });
    if (existingFine) {
      throw new ConflictException(
        `Biên bản vi phạm (ID: ${targetViolationId}) đã có khoản phạt (Mã: ${existingFine.fineCode}, ID: ${existingFine.id}).`,
      );
    }

    // 4. Lưu khoản phạt với trạng thái UNPAID (lấy readerId đồng bộ từ vi phạm)
    const creatorInfo = dto.createdBy ?? staffIdFromToken;
    const notes = creatorInfo
      ? appendNote(dto.notes, `Lập bởi thủ thư ID: ${creatorInfo}`)
      : (dto.notes ?? null);

    const fine = this.fineRepo.create({
      fineCode: this.generateFineCode(),
      violationId: violation.id,
      readerId: violation.readerId,
      amount: Number(dto.amount).toFixed(2),
      paidAmount: '0.00',
      status: FineStatus.UNPAID,
      paymentMethod: null,
      paidAt: null,
      collectedBy: null,
      notes,
    });

    try {
      const saved = await this.fineRepo.save(fine);

      return {
        message: 'Tạo khoản phạt thành công.',
        data: this.formatFineResponse(saved),
      };
    } catch (error: any) {
      if (String(error?.message || '').includes('UQ_fines_violation_id')) {
        throw new ConflictException(
          `Biên bản vi phạm (ID: ${targetViolationId}) đã có khoản phạt trước đó.`,
        );
      }
      throw error;
    }
  }

  async findAll(query: QueryFinesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.fineRepo
      .createQueryBuilder('fine')
      .leftJoinAndSelect('fine.violation', 'violation')
      .leftJoinAndSelect('violation.loan', 'loan')
      .leftJoinAndSelect('violation.loanDetail', 'loanDetail');

    if (query.readerId) {
      qb.andWhere('fine.readerId = :readerId', { readerId: query.readerId });
    }

    if (query.violationId) {
      qb.andWhere('fine.violationId = :violationId', {
        violationId: String(query.violationId),
      });
    }

    if (query.status) {
      qb.andWhere('fine.status = :status', { status: query.status });
    }

    qb.orderBy('fine.createdAt', 'DESC')
      .addOrderBy('fine.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items.map((item) => this.formatFineResponse(item)),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findUnpaid(query: QueryFinesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;

    const qb = this.fineRepo
      .createQueryBuilder('fine')
      .leftJoinAndSelect('fine.violation', 'violation')
      .where('fine.status IN (:...unpaidStatuses)', {
        unpaidStatuses: [FineStatus.UNPAID, FineStatus.PARTIALLY_PAID],
      });

    if (query.readerId) {
      qb.andWhere('fine.readerId = :readerId', { readerId: query.readerId });
    }

    qb.orderBy('fine.createdAt', 'DESC')
      .addOrderBy('fine.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();

    const totalUnpaidAmount = items.reduce((sum, item) => {
      const remaining = Number(item.amount) - Number(item.paidAmount);
      return sum + Math.max(0, remaining);
    }, 0);

    return {
      data: items.map((item) => this.formatFineResponse(item)),
      summary: {
        unpaidCountOnPage: items.length,
        totalUnpaidAmountOnPage: Number(totalUnpaidAmount.toFixed(2)),
      },
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findByReader(readerId: number, query: QueryFinesDto) {
    const result = await this.findAll({
      ...query,
      readerId,
    });

    const unpaidFines = await this.fineRepo.find({
      where: {
        readerId,
        status: In([FineStatus.UNPAID, FineStatus.PARTIALLY_PAID]),
      },
    });

    const outstandingBalance = unpaidFines.reduce((sum, f) => {
      return sum + Math.max(0, Number(f.amount) - Number(f.paidAmount));
    }, 0);

    return {
      ...result,
      summary: {
        readerId,
        unpaidCount: unpaidFines.length,
        outstandingBalance: Number(outstandingBalance.toFixed(2)),
      },
    };
  }

  async findOne(id: string) {
    const fine = await this.fineRepo.findOne({
      where: { id: String(id) },
      relations: {
        violation: {
          loan: true,
          loanDetail: true,
        },
      },
    });

    if (!fine) {
      throw new NotFoundException(
        `Không tìm thấy khoản phạt với ID = ${id}.`,
      );
    }

    return {
      data: this.formatFineResponse(fine),
    };
  }

  async updatePayment(
    id: string,
    dto: UpdateFinePaymentDto,
    staffIdFromToken?: number,
  ) {
    // Chỉ coi là nộp đủ khi người thu ghi rõ số tiền hoặc chọn PAID
    if (dto.status === FineStatus.UNPAID) {
      throw new BadRequestException(
        'Không thể chuyển khoản phạt về trạng thái UNPAID.',
      );
    }
    if (
      dto.paidAmount === undefined &&
      dto.status !== FineStatus.PAID &&
      dto.status !== FineStatus.WAIVED
    ) {
      throw new BadRequestException('Vui lòng nhập số tiền thanh toán.');
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Khóa trước rồi mới đọc số tiền đã nộp, để hai lần thu cùng lúc không ghi đè nhau
      const fineOwner = await queryRunner.manager.findOne(Fine, {
        where: { id: String(id) },
        select: { id: true, readerId: true },
      });
      if (fineOwner) {
        await lockReader(queryRunner.manager, fineOwner.readerId);
      }

      const fine = await queryRunner.manager.findOne(Fine, {
        where: { id: String(id) },
        relations: { violation: true },
      });

      if (!fine) {
        throw new NotFoundException(
          `Không tìm thấy khoản phạt với ID = ${id}.`,
        );
      }

      // Chặn thanh toán lại khoản phạt đã hoàn tất hoặc đã miễn/hủy
      if (fine.status === FineStatus.PAID) {
        throw new ConflictException(
          `Khoản phạt (Mã: ${fine.fineCode}, ID: ${id}) đã được thanh toán đầy đủ trước đó vào lúc ${fine.paidAt?.toISOString()}.`,
        );
      }

      if (fine.status === FineStatus.WAIVED) {
        throw new ConflictException(
          `Khoản phạt (Mã: ${fine.fineCode}, ID: ${id}) đã được miễn/hủy (WAIVED), không thể cập nhật thanh toán.`,
        );
      }

      const totalAmount = Number(fine.amount);
      const currentPaid = Number(fine.paidAmount);
      const remainingAmount = Number((totalAmount - currentPaid).toFixed(2));
      const now = new Date();
      const collectorId = dto.collectedBy ?? staffIdFromToken ?? null;

      // Trường hợp 1: Hủy / miễn khoản phạt (WAIVED)
      if (dto.status === FineStatus.WAIVED) {
        fine.status = FineStatus.WAIVED;
        fine.collectedBy = collectorId;
        if (dto.notes) {
          fine.notes = appendNote(fine.notes, `Miễn/Hủy phạt: ${dto.notes}`);
        }

        const savedWaived = await queryRunner.manager.save(Fine, fine);

        // Đồng bộ trạng thái vi phạm liên quan sang WAIVED nếu đang OPEN
        if (fine.violation && fine.violation.status === ViolationStatus.OPEN) {
          fine.violation.status = ViolationStatus.WAIVED;
          await queryRunner.manager.save(Violation, fine.violation);
        }

        await queryRunner.commitTransaction();

        return {
          message: 'Đã cập nhật miễn/hủy khoản phạt (WAIVED).',
          data: this.formatFineResponse(savedWaived),
        };
      }

      // Trường hợp 2: Ghi nhận thanh toán (PAID hoặc PARTIALLY_PAID)
      // Nếu không truyền paidAmount và status = PAID, thanh toán toàn bộ số tiền còn nợ
      const additionalPayment =
        dto.paidAmount !== undefined ? Number(dto.paidAmount) : remainingAmount;

      if (additionalPayment <= 0) {
        throw new BadRequestException(
          'Số tiền thanh toán phải lớn hơn 0.',
        );
      }

      if (additionalPayment > remainingAmount) {
        throw new BadRequestException(
          `Số tiền thanh toán (${additionalPayment}) vượt quá số tiền còn lại phải nộp (${remainingAmount}).`,
        );
      }

      const newPaidTotal = Number(
        (currentPaid + additionalPayment).toFixed(2),
      );
      const isFullyPaid = newPaidTotal >= totalAmount;

      fine.paidAmount = newPaidTotal.toFixed(2);
      fine.status = isFullyPaid ? FineStatus.PAID : FineStatus.PARTIALLY_PAID;
      fine.paymentMethod = dto.paymentMethod ?? fine.paymentMethod ?? PaymentMethod.CASH;
      fine.paidAt = now;
      fine.collectedBy = collectorId;

      if (dto.notes) {
        fine.notes = appendNote(fine.notes, dto.notes, 'Thanh toán');
      }

      const savedFine = await queryRunner.manager.save(Fine, fine);

      // Khi khoản phạt đã PAID đầy đủ -> cập nhật vi phạm liên quan sang RESOLVED (nếu đang OPEN)
      if (
        isFullyPaid &&
        fine.violation &&
        fine.violation.status === ViolationStatus.OPEN
      ) {
        fine.violation.status = ViolationStatus.RESOLVED;
        await queryRunner.manager.save(Violation, fine.violation);
      }

      await queryRunner.commitTransaction();

      return {
        message: isFullyPaid
          ? 'Cập nhật thanh toán khoản phạt thành công (PAID).'
          : 'Ghi nhận thanh toán một phần khoản phạt thành công (PARTIALLY_PAID).',
        data: this.formatFineResponse(savedFine),
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  private formatFineResponse(fine: Fine) {
    const amount = Number(fine.amount);
    const paidAmount = Number(fine.paidAmount);
    const remainingAmount =
      fine.status === FineStatus.WAIVED
        ? 0
        : Math.max(0, Number((amount - paidAmount).toFixed(2)));

    return {
      ...fine,
      amount,
      paidAmount,
      remainingAmount,
    };
  }

  private generateFineCode(): string {
    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `FIN-${datePart}-${randomPart}`;
  }
}