import { SimpleRating } from '@prisma/client';
import { 
    IsEnum,
    IsNumber,
    IsOptional,
    IsString,
    MaxLength,
} from 'class-validator';

export class UpdateEvaluationDto {
  @IsOptional()
  @IsEnum(SimpleRating)
  simpleRating?: SimpleRating;

  @IsOptional()
  @IsNumber()
  numericRating?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  notes?: string;
}
