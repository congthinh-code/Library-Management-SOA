import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumberString,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import { ReturnCondition } from '../../../common/enums/circulation.enum.js';

export class QueryReturnsDto {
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
  @IsNumberString()
  loanId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  readerId?: number;

  @IsOptional()
  @IsEnum(ReturnCondition)
  condition?: ReturnCondition;
}