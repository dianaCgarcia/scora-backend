import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  HttpCode,
} from '@nestjs/common';
import { CollectionsService } from './collections.service';
import { CreateCollectionDto } from './dto/create-collection.dto';
import { UpdateCollectionDto } from './dto/update-collection.dto';
import { CreateDetailFieldDto } from './dto/create-detail-field.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AddMemberDto } from './dto/add-member.dto';
import { UpdateMemberDto } from './dto/update-member.dto';
import { Request } from 'express';

@Controller('collections')
@UseGuards(JwtAuthGuard)
export class CollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  @Post()
  create(@Req() req: Request, @Body() dto: CreateCollectionDto) {
    return this.collectionsService.create({
      ownerId: req.user.id,
      ...dto,
    });
  }

  @Get()
  findAll(@Req() req: Request) {
    return this.collectionsService.findAllForUser(req.user.id);
  }

  @Get(':id')
  findOne(@Req() req: Request, @Param('id') id: string) {
    return this.collectionsService.findOne(id, req.user.id);
  }

  @Post(':id/members')
  addMember(
    @Param('id') collectionId: string,
    @Req() req: Request,
    @Body() dto: AddMemberDto,
  ) {
    return this.collectionsService.addMember({
      collectionId,
      requesterId: req.user.id,
      email: dto.email,
      permission: dto.permission,
    });
  }

  @Patch(':id/members/:userId')
  updateMember(
    @Param('id') collectionId: string,
    @Param('userId') memberUserId: string,
    @Req() req: Request,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.collectionsService.updateMember(
      collectionId,
      req.user.id,
      memberUserId,
      dto.permission,
    );
  }

  @Delete(':id/members/:userId')
  @HttpCode(204)
  removeMember(
    @Param('id') collectionId: string,
    @Param('userId') memberUserId: string,
    @Req() req: Request,
  ) {
    return this.collectionsService.removeMember(
      collectionId,
      req.user.id,
      memberUserId,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: UpdateCollectionDto,
  ) {
    return this.collectionsService.update(id, req.user.id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id') id: string, @Req() req: Request) {
    return this.collectionsService.remove(id, req.user.id);
  }

  @Post(':id/detail-fields')
  addDetailField(
    @Param('id') collectionId: string,
    @Req() req: Request,
    @Body() dto: CreateDetailFieldDto,
  ) {
    return this.collectionsService.addDetailField(
      collectionId,
      req.user.id,
      dto,
    );
  }

  @Delete(':id/detail-fields/:fieldId')
  @HttpCode(204)
  removeDetailField(
    @Param('id') collectionId: string,
    @Param('fieldId') fieldId: string,
    @Req() req: Request,
  ) {
    return this.collectionsService.removeDetailField(
      collectionId,
      req.user.id,
      fieldId,
    );
  }
}
