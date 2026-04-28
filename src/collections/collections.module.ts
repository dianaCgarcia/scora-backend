import { Module } from '@nestjs/common';
import { CollectionsService } from './collections.service';
import { CollectionsController } from './collections.controller';
import { PermissionsModule } from '../common/permissions/permissions.module';

@Module({
  controllers: [CollectionsController],
  providers: [CollectionsService],
  imports: [PermissionsModule]
})
export class CollectionsModule {}
