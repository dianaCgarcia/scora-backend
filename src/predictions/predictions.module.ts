import { Module } from '@nestjs/common';
import { PermissionsModule } from '../common/permissions/permissions.module';
import { PredictionsController } from './predictions.controller';
import { PredictionsService } from './predictions.service';

@Module({
  imports: [PermissionsModule],
  controllers: [PredictionsController],
  providers: [PredictionsService],
})
export class PredictionsModule {}
