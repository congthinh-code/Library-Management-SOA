import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsNumberString,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateFineDto {
  @IsNotEmpty({ message: 'violationId không được để trống.' })
  @IsNumberString({}, { message: 'violationId phải là chuỗi số hợp lệ.' })
  violationId: string;

  /**
   * TODO: Nếu nhóm thống nhất bảng mức phạt cố định theo ViolationType trong tương lai,
   * có thể cho phép tự động tính amount khi không truyền. Hiện tại nhận trực tiếp từ thủ thư có thẩm quyền.
   */
  @IsNotEmpty({ message: 'amount (số tiền phạt) không được để trống.' })
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'amount phải là số hợp lệ (tối đa 2 chữ số thập phân).' },
  )
  @Min(0.01, { message: 'Số tiền phạt phải lớn hơn 0 và không được âm.' })
  amount: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'createdBy phải là số nguyên.' })
  @IsPositive({ message: 'createdBy phải lớn hơn 0.' })
  createdBy?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}