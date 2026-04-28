import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ParseIntPipe, HttpCode } from '@nestjs/common';
import { CollectionsService } from './collections.service';
import { CreateCollectionDto } from './dto/create-collection.dto';
import { UpdateCollectionDto } from './dto/update-collection.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AddMemberDto } from './dto/add-member.dto';
import { Request } from 'express';

@Controller('collections')
@UseGuards(JwtAuthGuard)

export class CollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  @Post()
  create(@Req() req: Request, @Body() dto: CreateCollectionDto) {
    return this.collectionsService.create({
      ownerId: req.user.id,
      name: dto.name,
      ratingType: dto.ratingType,
    });
  }

  @Get()
  findAll(@Req() req: Request) {
    return this.collectionsService.findAllForUser(req.user.id);
  }

  @Get(':id')
  findOne(@Req() req: Request, @Param('id') id: string) {
    return this.collectionsService.findOne(+id, req.user.id);
  }

  @Post(':id/members')
  addMember(
    @Param('id', ParseIntPipe) collectionId: number,
    @Req() req: Request,
    @Body() dto: AddMemberDto,
  ) {
    return this.collectionsService.addMember({
      collectionId,
      requesterId: req.user.id,
      userId: dto.userId,
      permission: dto.permission,
    });
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
    @Body() dto: UpdateCollectionDto,
  ) {
    return this.collectionsService.update(id, req.user.id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    return this.collectionsService.remove(id, req.user.id);
  }
}
