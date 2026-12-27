import { RatingType } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Trim } from '../../common/decorators/trim.decorator';
import { CreateDetailFieldDto } from './create-detail-field.dto';

export class CreateCollectionDto {
  @Trim()
  @IsString()
  @MinLength(3)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsEnum(RatingType)
  ratingType!: RatingType;

  @IsOptional()
  @IsNumber()
  numericMin?: number;

  @IsOptional()
  @IsNumber()
  numericMax?: number;

  @IsOptional()
  @IsBoolean()
  allowDecimals?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateDetailFieldDto)
  detailFields?: CreateDetailFieldDto[];
}
