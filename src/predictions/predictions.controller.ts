import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreatePredictionDto } from './dto/create-prediction.dto';
import { PredictionsService } from './predictions.service';

@Controller('predictions')
@UseGuards(JwtAuthGuard)
export class PredictionsController {
  constructor(private readonly predictionsService: PredictionsService) {}

  // No guarda nada: la foto se usa para la consulta y se descarta.
  @Post()
  @HttpCode(200)
  predict(@Req() req: Request, @Body() dto: CreatePredictionDto) {
    return this.predictionsService.predict(req.user.id, dto);
  }
}
