import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

import { SimpleRating } from '@prisma/client';

export class CreateEvaluationDto {
  @IsOptional()
  @IsEnum(SimpleRating)
  simpleRating?: SimpleRating;

  @IsOptional()
  @IsNumber()
  numericRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}