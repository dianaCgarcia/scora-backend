import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../common/cloudinary.service';
import {
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { Permission } from '@prisma/client';

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  private async getCollectionWithPermission(
    collectionId: number,
    userId: number,
    requiredPermission: 'read' | 'write',
  ) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      include: { members: true },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    const isOwner = collection.ownerId === userId;

    const member = collection.members.find(
      (m) => m.userId === userId,
    );

    const canRead =
      isOwner ||
      member?.permission === Permission.READ ||
      member?.permission === Permission.WRITE;

    const canWrite =
      isOwner || member?.permission === Permission.WRITE;

    if (requiredPermission === 'read' && !canRead) {
      throw new ForbiddenException('No permission to view items');
    }

    if (requiredPermission === 'write' && !canWrite) {
      throw new ForbiddenException('No permission to modify items');
    }

    return collection;
  }
  
  async create(
    collectionId: number,
    userId: number,
    dto: CreateItemDto,
  ) {
    await this.getCollectionWithPermission(collectionId, userId, 'write');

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
      if (error.code === 'P2002') {
        throw new ConflictException(
          'Item name already exists in this collection',
        );
      }
      throw error;
    }
  }

  async findAll(collectionId: number, userId: number) {
    await this.getCollectionWithPermission(collectionId, userId, 'read');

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
    await this.getCollectionWithPermission(collectionId, userId, 'read');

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
    await this.getCollectionWithPermission(collectionId, userId, 'write');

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
      if (error.code === 'P2002') {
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
    await this.getCollectionWithPermission(collectionId, userId, 'write');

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
