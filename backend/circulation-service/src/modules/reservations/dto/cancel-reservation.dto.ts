import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class CancelReservationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'readerId phải là số nguyên.' })
  @IsPositive({ message: 'readerId phải lớn hơn 0.' })
  readerId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}