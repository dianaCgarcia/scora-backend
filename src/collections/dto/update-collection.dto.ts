import { RatingType } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { Trim } from '../../common/decorators/trim.decorator';

export class UpdateCollectionDto {
  // Se puede omitir, pero no mandar null.
  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @MinLength(3)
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
