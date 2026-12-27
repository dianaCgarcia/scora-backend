import { Module } from '@nestjs/common';
import { UploadsController } from './uploads.controller';
import { R2Module } from '../common/r2/r2.module';
import { PermissionsModule } from '../common/permissions/permissions.module';

@Module({
  imports: [R2Module, PermissionsModule],
  controllers: [UploadsController],
})
export class UploadsModule {}
