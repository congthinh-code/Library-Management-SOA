import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsPositive,
} from 'class-validator';

export class ApproveRenewalDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'processedBy phải là số nguyên.' })
  @IsPositive({ message: 'processedBy phải lớn hơn 0.' })
  processedBy?: number;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'approvedDueDate phải đúng định dạng ngày ISO 8601.' },
  )
  approvedDueDate?: string;
}