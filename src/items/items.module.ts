import { Module } from '@nestjs/common';
import { ItemsService } from './items.service';
import { ItemsController } from './items.controller';
import { CloudinaryModule } from '../common/cloudinary.module';

@Module({
  imports: [CloudinaryModule],
  controllers: [ItemsController],
  providers: [ItemsService],
})
export class ItemsModule {}
