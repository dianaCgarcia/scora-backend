import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../common/cloudinary.service';
import {
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,

    private readonly cloudinaryService: CloudinaryService,
  ) {}
  
  async create(
    collectionId: number,
    userId: number,
    dto: CreateItemDto,
  ) {
    await this.permissions.verify(collectionId, userId, 'write');

    if (dto.imageUrl && !dto.imagePublicId || !dto.imageUrl && dto.imagePublicId) {
      throw new BadRequestException("Invalid image data");
    }
    
    try {
      return await this.prisma.item.create({
        data: {
          name: dto.name,
          imageUrl: dto.imageUrl,
          imagePublicId: dto.imagePublicId,
          collection: {
            connect: { id: collectionId },
          },
        },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Item name already exists in this collection',
        );
      }
      throw error;
    }
  }

  async findAll(collectionId: number, userId: number) {
    await this.permissions.verify(collectionId, userId, 'read');

    return this.prisma.item.findMany({
      where: { collectionId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(
    collectionId: number,
    itemId: number,
    userId: number,
  ) {
    await this.permissions.verify(collectionId, userId, 'read');

    const item = await this.prisma.item.findFirst({
      where: {
        id: itemId,
        collectionId,
      },
    });

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    return item;
  }

  async update(
    collectionId: number,
    itemId: number,
    userId: number,
    dto: UpdateItemDto,
  ) {
    await this.permissions.verify(collectionId, userId, 'write');

    const existingItem = await this.prisma.item.findFirst({
      where: {
        id: itemId,
        collectionId,
      },
    });

    if (!existingItem) {
      throw new NotFoundException('Item not found');
    }

    if (dto.imagePublicId && existingItem.imagePublicId && dto.imagePublicId !== existingItem.imagePublicId) {
      await this.cloudinaryService.deleteImage(existingItem.imagePublicId);
    }

    try {
      return await this.prisma.item.update({
        where: { id: itemId },
        data: {
          name: dto.name,
          imageUrl: dto.imageUrl,
          imagePublicId: dto.imagePublicId,
        },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Item name already exists in this collection',
        );
      }
      throw error;
    }
  }

  async remove(
    collectionId: number,
    itemId: number,
    userId: number,
  ) {
    await this.permissions.verify(collectionId, userId, 'write');

    const existingItem = await this.prisma.item.findFirst({
      where: {
        id: itemId,
        collectionId,
      },
    });

    if (!existingItem) {
      throw new NotFoundException('Item not found');
    }

    if (existingItem.imagePublicId) {
      await this.cloudinaryService.deleteImage(existingItem.imagePublicId);
    }

    await this.prisma.item.delete({
      where: { id: itemId },
    });

    return;
  }
}
