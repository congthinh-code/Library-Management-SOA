import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumberString,
  IsOptional,
  Max,
  Min,
} from 'class-validator';
import {
  LoanDetailStatus,
  LoanStatus,
} from '../../../common/enums/circulation.enum.js';

export class QueryLoansDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page phải là số nguyên.' })
  @Min(1, { message: 'page phải lớn hơn hoặc bằng 1.' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit phải là số nguyên.' })
  @Min(1)
  @Max(100, { message: 'limit tối đa là 100.' })
  limit?: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'readerId phải là số nguyên.' })
  @Min(1)
  readerId?: number;

  @IsOptional()
  @IsEnum(LoanStatus, {
    message:
      'status phải thuộc: BORROWED, PARTIALLY_RETURNED, RETURNED, OVERDUE.',
  })
  status?: LoanStatus;

  @IsOptional()
  @IsEnum(LoanDetailStatus, {
    message:
      'detailStatus phải thuộc: BORROWED, RETURNED, OVERDUE, LOST.',
  })
  detailStatus?: LoanDetailStatus;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean({ message: 'overdueOnly phải là giá trị boolean (true/false).' })
  overdueOnly?: boolean;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'fromDate phải đúng định dạng ISO 8601 (YYYY-MM-DD).' },
  )
  fromDate?: string;

  @IsOptional()
  @IsDateString(
    {},
    { message: 'toDate phải đúng định dạng ISO 8601 (YYYY-MM-DD).' },
  )
  toDate?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'bookId phải là chuỗi số hợp lệ.' })
  bookId?: string;

  @IsOptional()
  @IsNumberString({}, { message: 'bookCopyId phải là chuỗi số hợp lệ.' })
  bookCopyId?: string;

  @IsOptional()
  @IsIn(['ASC', 'DESC'], { message: 'sortOrder chỉ nhận ASC hoặc DESC.' })
  sortOrder?: 'ASC' | 'DESC' = 'DESC';
}