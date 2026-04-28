import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, ParseIntPipe, Req } from '@nestjs/common';
import { ItemsService } from './items.service';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Request } from 'express';

@Controller('collections/:collectionId/items')
@UseGuards(JwtAuthGuard)

export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Post()
  create(@Param('collectionId', ParseIntPipe) collectionId: number,
    @Req() req: Request,
    @Body() dto: CreateItemDto,
  ) {
    return this.itemsService.create(
      collectionId,
      req.user.id,
      dto,
    );
  }

  @Get()
  findAll(
    @Param('collectionId', ParseIntPipe) collectionId: number,
    @Req() req: Request,
  ) {
    return this.itemsService.findAll(
      collectionId,
      req.user.id,
    );
  }

  @Get(':itemId')
  findOne(
    @Param('collectionId', ParseIntPipe) collectionId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Req() req: Request,
  ) {
    return this.itemsService.findOne(
      collectionId,
      itemId,
      req.user.id,
    );
  }
  
  @Patch(':itemId')
  update(@Param('collectionId', ParseIntPipe) collectionId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Req() req: Request,
    @Body() dto: UpdateItemDto,
  ) {
    return this.itemsService.update(collectionId,
      itemId,
      req.user.id,
      dto);
  }

  @Delete(':itemId')
  remove(
    @Param('collectionId', ParseIntPipe) collectionId: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Req() req: Request,
  ) {
    return this.itemsService.remove(collectionId, itemId, req.user.id);
  }
}
