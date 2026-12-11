import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ViolationType } from '../../../common/enums/circulation.enum.js';

export class CreateViolationDto {
  @IsNotEmpty({ message: 'readerId không được để trống.' })
  @Type(() => Number)
  @IsInt({ message: 'readerId phải là số nguyên.' })
  @IsPositive({ message: 'readerId phải lớn hơn 0.' })
  readerId: number;

  @IsOptional()
  @IsNumberString({}, { message: 'loanId phải là chuỗi số hợp lệ.' })
  loanId?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'loanDetailId phải là chuỗi số hợp lệ.' })
  loanDetailId?: string;

  @IsNotEmpty({ message: 'violationType không được để trống.' })
  @IsEnum(ViolationType, {
    message:
      'violationType phải thuộc một trong các giá trị: OVERDUE, DAMAGED_BOOK, LOST_BOOK, OTHER.',
  })
  violationType: ViolationType;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'overdueDays phải là số nguyên.' })
  @Min(0, { message: 'overdueDays không được âm.' })
  overdueDays?: number;

  @IsNotEmpty({ message: 'description (mô tả vi phạm) không được để trống.' })
  @IsString()
  @MaxLength(500)
  description: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'recordedBy phải là số nguyên.' })
  @IsPositive({ message: 'recordedBy phải lớn hơn 0.' })
  recordedBy?: number;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'recordedAt phải đúng định dạng ngày giờ ISO 8601.' },
  )
  recordedAt?: string;
}