import { IsBase64, IsIn, IsUUID, MaxLength } from 'class-validator';

// 5 MB en base64. La app manda la foto ya achicada (unos 300 KB).
const MAX_IMAGE_LENGTH = 5 * 1024 * 1024;

export class CreatePredictionDto {
  @IsUUID()
  collectionId!: string;

  // Sin el prefijo "data:image/...;base64,".
  @MaxLength(MAX_IMAGE_LENGTH)
  @IsBase64()
  imageBase64!: string;

  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mediaType!: 'image/jpeg' | 'image/png' | 'image/webp';

  // Idioma de la explicación.
  @IsIn(['es', 'en'])
  language!: 'es' | 'en';
}
