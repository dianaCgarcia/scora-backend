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