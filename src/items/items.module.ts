import { Module } from '@nestjs/common';
import { ItemsService } from './items.service';
import { ItemsController } from './items.controller';
import { CloudinaryModule } from '../common/cloudinary.module';
import { PermissionsModule } from '../common/permissions/permissions.module';

@Module({
  imports: [CloudinaryModule, PermissionsModule],
  controllers: [ItemsController],
  providers: [ItemsService],
})
export class ItemsModule {}
