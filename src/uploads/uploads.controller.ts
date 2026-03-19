import { Controller, Get, UseGuards } from '@nestjs/common';
import { CloudinaryService } from '../common/cloudinary.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('uploads')
@UseGuards(JwtAuthGuard)
export class UploadsController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @Get('signature')
  getSignature() {
    return this.cloudinaryService.generateSignature();
  }
}