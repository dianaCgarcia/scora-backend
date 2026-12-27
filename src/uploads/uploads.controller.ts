import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { R2Service } from '../common/r2/r2.service';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { PresignUploadDto } from './dto/presign-upload.dto';

@Controller('uploads')
@UseGuards(JwtAuthGuard)
export class UploadsController {
  constructor(
    private readonly r2Service: R2Service,
    private readonly permissions: CollectionPermissionsService,
  ) {}

  // Devuelve una URL de PUT firmada para subir directo a R2 (el archivo nunca
  // pasa por el backend). Requiere WRITE u OWNER sobre la colección destino,
  // porque la key incluye el collectionId (items/{collectionId}/{uuid}.ext).
  @Post('presign')
  async presign(@Req() req: Request, @Body() dto: PresignUploadDto) {
    await this.permissions.verify(dto.collectionId, req.user.id, 'write');

    return this.r2Service.createPresignedUpload(
      dto.collectionId,
      dto.contentType,
    );
  }
}
