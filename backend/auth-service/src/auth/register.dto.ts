import {
  IsString, IsEmail, MinLength, MaxLength,
  Matches, IsIn, IsOptional
} from 'class-validator';

export class RegisterDto {
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  @Matches(/^[a-zA-Z0-9._-]+$/)
  username: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/\S/)
  password: string;

  @IsEmail()
  @MaxLength(150)
  email: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(150)
  fullName: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9]{9,15}$/)
  phone?: string;

  @IsIn(['STUDENT', 'LECTURER'])
  readerType: 'STUDENT' | 'LECTURER';
}