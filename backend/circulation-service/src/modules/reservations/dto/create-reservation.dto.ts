import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateReservationDto {
  @IsNotEmpty({ message: 'readerId không được để trống.' })
  @Type(() => Number)
  @IsInt({ message: 'readerId phải là số nguyên.' })
  @IsPositive({ message: 'readerId phải lớn hơn 0.' })
  readerId: number;

  @IsNotEmpty({ message: 'bookId không được để trống.' })
  @IsNumberString({}, { message: 'bookId phải là chuỗi số hợp lệ.' })
  bookId: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}