import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { RenewalRequestStatus } from '../../../common/enums/circulation.enum.js';

export class QueryRenewalsDto {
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
  @IsEnum(RenewalRequestStatus)
  status?: RenewalRequestStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  readerId?: number;

  @IsOptional()
  @IsNumberString()
  loanDetailId?: string;
}