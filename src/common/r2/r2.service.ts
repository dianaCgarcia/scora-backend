import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'crypto';

// R2 solo almacena la imagen tal cual llega (sin transformaciones server-side).
// La compresión/resize sigue pasando 100% en el cliente con expo-image-manipulator.
const ALLOWED_CONTENT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const PRESIGN_EXPIRES_SECONDS = 300; // 5 minutos

export interface PresignedUpload {
  uploadUrl: string;
  key: string;
  publicUrl: string;
  expiresIn: number;
}

/**
 * Reemplaza a CloudinaryService. R2 es compatible con la API de S3, así que
 * usamos el SDK de AWS apuntando al endpoint de Cloudflare.
 *
 * Estructura de key acordada: items/{collectionId}/{uuid}.{ext}
 * (una carpeta por colección, sin subcarpeta por ítem — ver docs/09_R2_MIGRATION.md).
 */
@Injectable()
export class R2Service {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly publicUrl: string;

  constructor(private readonly configService: ConfigService) {
    const accountId = this.configService.getOrThrow<string>('R2_ACCOUNT_ID');

    this.client = new S3Client({
      region: 'auto',
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      // Por defecto el SDK firma la URL con el checksum de un body vacío
      // (x-amz-checksum-crc32=AAAAAA==), que no coincide con la imagen real.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      credentials: {
        accessKeyId: this.configService.getOrThrow<string>(
          'R2_ACCESS_KEY_ID',
        ),
        secretAccessKey: this.configService.getOrThrow<string>(
          'R2_SECRET_ACCESS_KEY',
        ),
      },
    });

    this.bucket = this.configService.getOrThrow<string>('R2_BUCKET_NAME');
    this.publicUrl = this.configService
      .getOrThrow<string>('R2_PUBLIC_URL')
      .replace(/\/$/, '');
  }

  async createPresignedUpload(
    collectionId: string,
    contentType: string,
  ): Promise<PresignedUpload> {
    const extension = ALLOWED_CONTENT_TYPES[contentType];

    if (!extension) {
      throw new BadRequestException(
        `Tipo de archivo no permitido: "${contentType}". Solo se aceptan imágenes (image/jpeg, image/png, image/webp).`,
      );
    }

    const key = `items/${collectionId}/${randomUUID()}.${extension}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: PRESIGN_EXPIRES_SECONDS,
    });

    return {
      uploadUrl,
      key,
      publicUrl: `${this.publicUrl}/${key}`,
      expiresIn: PRESIGN_EXPIRES_SECONDS,
    };
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }
}
