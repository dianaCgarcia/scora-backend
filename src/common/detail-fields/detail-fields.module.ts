import { Module } from '@nestjs/common';
import { DetailFieldValidationService } from './detail-field-validation.service';

@Module({
  providers: [DetailFieldValidationService],
  exports: [DetailFieldValidationService],
})
export class DetailFieldsModule {}
