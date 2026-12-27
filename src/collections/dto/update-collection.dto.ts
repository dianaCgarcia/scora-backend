import { RatingType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class UpdateCollectionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  // NOTA: ratingType, numericMin, numericMax y allowDecimals solo pueden
  // modificarse si la colección todavía no tiene evaluaciones registradas
  // (ver CollectionsService.update). Una vez que hay evaluaciones, el
  // servicio rechaza el cambio con 400 aunque el DTO los acepte.
  @IsOptional()
  @IsEnum(RatingType)
  ratingType?: RatingType;

  @IsOptional()
  @IsNumber()
  numericMin?: number;

  @IsOptional()
  @IsNumber()
  numericMax?: number;

  @IsOptional()
  @IsBoolean()
  allowDecimals?: boolean;
}
