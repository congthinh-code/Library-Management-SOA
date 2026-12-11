import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  FineStatus,
  PaymentMethod,
} from '../../../common/enums/circulation.enum.js';

export class UpdateFinePaymentDto {
  @IsOptional()
  @IsEnum(FineStatus, {
    message:
      'status phải thuộc một trong các giá trị: UNPAID, PARTIALLY_PAID, PAID, WAIVED.',
  })
  status?: FineStatus;

  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'paidAmount phải là số hợp lệ.' },
  )
  @Min(0, { message: 'Số tiền thanh toán không được âm.' })
  paidAmount?: number;

  @IsOptional()
  @IsEnum(PaymentMethod, {
    message:
      'paymentMethod phải thuộc một trong các giá trị: CASH, BANK_TRANSFER, EWALLET.',
  })
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'collectedBy phải là số nguyên.' })
  @IsPositive({ message: 'collectedBy phải lớn hơn 0.' })
  collectedBy?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}