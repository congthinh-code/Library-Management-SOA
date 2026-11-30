import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { ReturnCondition } from '../../../common/enums/circulation.enum.js';

export class ReturnBookItemDto {
  @IsNotEmpty({ message: 'bookCopyId không được để trống.' })
  @IsNumberString({}, { message: 'bookCopyId phải là chuỗi số hợp lệ.' })
  bookCopyId: string;

  @IsOptional()
  @IsEnum(ReturnCondition, {
    message: 'condition phải thuộc một trong các giá trị: GOOD, DAMAGED, LOST.',
  })
  condition?: ReturnCondition;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class CreateReturnDto {
  @IsNotEmpty({ message: 'loanId không được để trống.' })
  @IsNumberString({}, { message: 'loanId phải là chuỗi số hợp lệ.' })
  loanId: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'staffId phải là số nguyên.' })
  @IsPositive({ message: 'staffId phải lớn hơn 0.' })
  staffId?: number;

  @IsArray({ message: 'items phải là một mảng danh sách sách trả.' })
  @ArrayMinSize(1, { message: 'Phải có ít nhất 1 cuốn sách trong yêu cầu trả.' })
  @ValidateNested({ each: true })
  @Type(() => ReturnBookItemDto)
  items: ReturnBookItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}