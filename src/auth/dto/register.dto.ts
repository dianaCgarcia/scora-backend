import {
  IsEmail,
  IsOptional,
  IsString,
  IsNotEmpty,
  MinLength,
  IsEnum,
} from 'class-validator';
import { Language } from '@prisma/client';

export class RegisterDto {
  // Obligatorio: el login es solo por email, sin él la cuenta no podría entrar.
  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  username?: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsEnum(Language)
  language?: Language;
}