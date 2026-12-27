import {
  ArrayNotEmpty,
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class DetailValueInputDto {
  @IsUUID()
  fieldId!: string;

  @IsOptional()
  @IsString()
  valueString?: string;

  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  valueStringArray?: string[];

  @IsOptional()
  @IsNumber()
  valueNumber?: number;
}
