import {
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Trim } from '../../common/decorators/trim.decorator';
import { DetailValueInputDto } from '../../common/dto/detail-value-input.dto';

export class CreateItemDto {
  @IsUUID()
  collectionId!: string;

  @Trim()
  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  // Guarda la "key" del objeto en R2 (ej. items/{collectionId}/{uuid}.jpg),
  // devuelta por POST /uploads/presign. Se usa para borrar el objeto viejo
  // al reemplazar o eliminar el ítem.
  @IsOptional()
  @IsString()
  imagePublicId?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DetailValueInputDto)
  detailValues?: DetailValueInputDto[];
}
