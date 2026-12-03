import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateBookCopyDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  copyCode: string;
}
