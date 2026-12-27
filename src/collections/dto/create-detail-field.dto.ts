import { DetailFieldType } from '@prisma/client';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';

export class CreateDetailFieldDto {
  @Trim()
  @IsString()
  @MinLength(1)
  name!: string;

  @IsEnum(DetailFieldType)
  type!: DetailFieldType;

  @IsOptional()
  @IsBoolean()
  required?: boolean;

  // Opciones iniciales para MULTI_STRING. Se normalizan (mayúsculas + trim)
  // y se deduplican antes de guardarse como DetailOption.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  options?: string[];
}
