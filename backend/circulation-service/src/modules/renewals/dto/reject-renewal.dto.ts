import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class RejectRenewalDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'processedBy phải là số nguyên.' })
  @IsPositive({ message: 'processedBy phải lớn hơn 0.' })
  processedBy?: number;

  @IsNotEmpty({ message: 'rejectReason (lý do từ chối) không được để trống.' })
  @IsString()
  @MaxLength(500)
  rejectReason: string;
}