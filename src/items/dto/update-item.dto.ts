import {
  IsArray,
  IsOptional,
  IsString,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Trim } from '../../common/decorators/trim.decorator';
import { DetailValueInputDto } from '../../common/dto/detail-value-input.dto';

export class UpdateItemDto {
  // Se puede omitir, pero no mandar null.
  @ValidateIf((_, value) => value !== undefined)
  @Trim()
  @IsString()
  @MinLength(1)
  name?: string;

  // imageUrl e imagePublicId van siempre juntos. Los dos en null quitan la imagen.
  @IsOptional()
  @IsString()
  imageUrl?: string | null;

  @IsOptional()
  @IsString()
  imagePublicId?: string | null;

  // Solo se validan/reemplazan los fields presentes en este array;
  // el resto de los detailValues existentes no se tocan.
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DetailValueInputDto)
  detailValues?: DetailValueInputDto[];
}
