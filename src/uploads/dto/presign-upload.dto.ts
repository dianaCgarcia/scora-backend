import { IsIn, IsUUID } from 'class-validator';

export class PresignUploadDto {
  @IsUUID()
  collectionId!: string;

  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  contentType!: string;
}
