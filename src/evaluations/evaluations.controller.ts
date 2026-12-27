import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  Req,
  UseGuards,
} from '@nestjs/common';
import { EvaluationsService } from './evaluations.service';
import { UpsertEvaluationDto } from './dto/upsert-evaluation.dto';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('evaluations')
@UseGuards(JwtAuthGuard)
export class EvaluationsController {
  constructor(private readonly evaluationsService: EvaluationsService) {}

  // Upsert por (itemId, userId). Ver doc 07, diagrama de secuencia "Evaluación Dinámica".
  @Post()
  upsert(@Req() req: Request, @Body() dto: UpsertEvaluationDto) {
    return this.evaluationsService.upsert(req.user.id, dto);
  }

  @Get('item/:itemId')
  findAllForItem(@Param('itemId') itemId: string, @Req() req: Request) {
    return this.evaluationsService.findAllForItem(itemId, req.user.id);
  }

  @Delete('item/:itemId')
  remove(@Param('itemId') itemId: string, @Req() req: Request) {
    return this.evaluationsService.remove(req.user.id, itemId);
  }
}
