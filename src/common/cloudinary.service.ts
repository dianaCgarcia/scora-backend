import { Injectable } from '@nestjs/common';
import { v2 as cloudinary, UploadApiResponse, UploadApiErrorResponse } from 'cloudinary';
import { Readable } from 'stream';

@Injectable()
export class CloudinaryService {
  async uploadImage(file: Express.Multer.File): Promise<string> {
    return new Promise((resolve, reject) => {
      const upload = cloudinary.uploader.upload_stream(
        (error: UploadApiErrorResponse, result: UploadApiResponse) => {
        if (error) return reject(error);
        
        if (!result) {
            return reject(new Error('Error al subir imagen: El resultado de Cloudinary es indefinido.'));
        }
        resolve(result.secure_url); 
      });
      const stream = new Readable();
      stream.push(file.buffer);
      stream.push(null);

      stream.pipe(upload);
    });
  }
}