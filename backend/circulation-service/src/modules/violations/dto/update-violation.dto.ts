import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ViolationStatus } from '../../../common/enums/circulation.enum.js';

export class UpdateViolationDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsEnum(ViolationStatus, {
    message: 'status phải thuộc một trong các giá trị: OPEN, RESOLVED, WAIVED.',
  })
  status?: ViolationStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'overdueDays phải là số nguyên.' })
  @Min(0, { message: 'overdueDays không được âm.' })
  overdueDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'recordedBy phải là số nguyên.' })
  @IsPositive({ message: 'recordedBy phải lớn hơn 0.' })
  recordedBy?: number;
}