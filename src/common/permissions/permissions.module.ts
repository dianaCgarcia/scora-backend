import { Module } from '@nestjs/common';
import { CollectionPermissionsService } from './collection-permissions.service';

@Module({
  providers: [CollectionPermissionsService],
  exports: [CollectionPermissionsService],
})

export class PermissionsModule {}