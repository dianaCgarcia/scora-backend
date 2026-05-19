import { Controller, Get, Post, Body, Patch, Param, Delete, Req, UseGuards } from '@nestjs/common';
import { EvaluationsService } from './evaluations.service';
import { CreateEvaluationDto } from './dto/create-evaluation.dto';
import { UpdateEvaluationDto } from './dto/update-evaluation.dto';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('items/:itemId/evaluations')
@UseGuards(JwtAuthGuard)

export class EvaluationsController {
  constructor(private readonly evaluationsService: EvaluationsService) {}

  @Post()
  create(
    @Param('itemId') itemId: number,
    @Req() req: Request,
    @Body() createEvaluationDto: CreateEvaluationDto) {
    return this.evaluationsService.create(
      createEvaluationDto, 
      req.user.id, 
      itemId
    );
  }

  @Patch(':id')
  update(@Param('itemId') itemId: number, 
  @Req() req: Request,
  @Body() dto: UpdateEvaluationDto) {
    return this.evaluationsService.update(itemId, dto, req.user.id);
  }

  @Delete(':id')
  remove(
    @Param('itemId') itemId: number,
    @Req() req: Request
  ) {
    return this.evaluationsService.remove(itemId, req.user.id);
  }
}
