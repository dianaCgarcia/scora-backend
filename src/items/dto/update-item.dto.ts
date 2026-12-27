import {
  IsArray,
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DetailValueInputDto } from '../../common/dto/detail-value-input.dto';

export class UpdateItemDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  imagePublicId?: string;

  // Solo se validan/reemplazan los fields presentes en este array;
  // el resto de los detailValues existentes no se tocan.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DetailValueInputDto)
  detailValues?: DetailValueInputDto[];
}
