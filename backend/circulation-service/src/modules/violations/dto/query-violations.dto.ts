import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import {
  ViolationStatus,
  ViolationType,
} from '../../../common/enums/circulation.enum.js';

export class QueryViolationsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  readerId?: number;

  @IsOptional()
  @IsNumberString()
  loanId?: string;

  @IsOptional()
  @IsNumberString()
  loanDetailId?: string;

  @IsOptional()
  @IsEnum(ViolationType)
  violationType?: ViolationType;

  @IsOptional()
  @IsEnum(ViolationStatus)
  status?: ViolationStatus;
}