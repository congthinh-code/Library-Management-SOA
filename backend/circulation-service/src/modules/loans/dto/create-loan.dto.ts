
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CIRCULATION_RULES } from '../../../common/constants/circulation.constants.js';

export class CreateLoanItemDto {
  @ApiProperty({
    description: 'ID bản sao sách từ Catalog Service',
    example: '1001',
  })
  @IsNotEmpty()
  @IsNumberString()
  bookCopyId: string;

  @ApiPropertyOptional({
    description: 'Ghi chú riêng cho bản sao sách',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateLoanDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  @IsPositive()
  readerId: number;

  @ApiPropertyOptional({ example: '1' })
  @IsOptional()
  @IsString()
  reservationId?: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  staffId?: number;

  @ApiPropertyOptional({
    example: '2026-12-30T17:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({
    description: 'Ghi chú chung cho phiếu mượn',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @ApiProperty({
    type: [CreateLoanItemDto],
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(CIRCULATION_RULES.MAX_ACTIVE_BOOKS_PER_READER)
  @ArrayUnique((item: CreateLoanItemDto) => item.bookCopyId)
  @ValidateNested({ each: true })
  @Type(() => CreateLoanItemDto)
  items: CreateLoanItemDto[];
}
