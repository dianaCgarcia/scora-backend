import { Injectable } from '@nestjs/common';
import { v2 as cloudinary } from 'cloudinary';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class CloudinaryService {
  constructor(private configService: ConfigService) {
    cloudinary.config({
      cloud_name: this.configService.getOrThrow<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: this.configService.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: this.configService.getOrThrow<string>('CLOUDINARY_API_SECRET'),
    });
  }

  generateSignature() {
    const timestamp = Math.round(new Date().getTime() / 1000);
    const folder = 'evaluations';

    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder },
      this.configService.getOrThrow<string>('CLOUDINARY_API_SECRET'),
    );

    return {
      timestamp,
      folder,
      signature,
      apiKey: this.configService.getOrThrow<string>('CLOUDINARY_API_KEY'),
      cloudName: this.configService.getOrThrow<string>('CLOUDINARY_CLOUD_NAME'),
    };
  }

  async deleteImage(publicId: string) {
    return cloudinary.uploader.destroy(publicId);
  }
}