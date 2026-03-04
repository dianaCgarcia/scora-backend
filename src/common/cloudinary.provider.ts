import { v2 as cloudinary } from 'cloudinary';
import { ConfigService } from '@nestjs/config';

export const CloudinaryProvider = {
  provide: 'CLOUDINARY',
  inject: [ConfigService],
  useFactory: (configService: ConfigService) => {
    
    const cloudinaryUrl = configService.get<string>('CLOUDINARY_URL');
    
    return cloudinary.config({
      cloudinary_url: cloudinaryUrl,
    });
  },
};