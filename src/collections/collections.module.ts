import { Module } from '@nestjs/common';
import { CollectionsService } from './collections.service';
import { CollectionsController } from './collections.controller';
import { PermissionsModule } from '../common/permissions/permissions.module';
import { UsersModule } from '../users/users.module';

@Module({
  controllers: [CollectionsController],
  providers: [CollectionsService],
  imports: [PermissionsModule, UsersModule],
})
export class CollectionsModule {}
