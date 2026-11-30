import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateRenewalDto {
  @IsNotEmpty({ message: 'loanDetailId không được để trống.' })
  @IsNumberString({}, { message: 'loanDetailId phải là chuỗi số hợp lệ.' })
  loanDetailId: string;

  @IsNotEmpty({ message: 'readerId không được để trống.' })
  @Type(() => Number)
  @IsInt({ message: 'readerId phải là số nguyên.' })
  @IsPositive({ message: 'readerId phải lớn hơn 0.' })
  readerId: number;

  @IsNotEmpty({ message: 'requestedDueDate không được để trống.' })
  @IsDateString(
    {},
    { message: 'requestedDueDate phải đúng định dạng ngày ISO 8601.' },
  )
  requestedDueDate: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}