import { Module } from '@nestjs/common';
import { ItemsService } from './items.service';
import { ItemsController } from './items.controller';
import { R2Module } from '../common/r2/r2.module';
import { PermissionsModule } from '../common/permissions/permissions.module';
import { DetailFieldsModule } from '../common/detail-fields/detail-fields.module';

@Module({
  imports: [R2Module, PermissionsModule, DetailFieldsModule],
  controllers: [ItemsController],
  providers: [ItemsService],
})
export class ItemsModule {}
