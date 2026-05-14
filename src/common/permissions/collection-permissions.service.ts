import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Permission } from '@prisma/client';

@Injectable()
export class CollectionPermissionsService {
  constructor(private prisma: PrismaService) {}

  async verify(
    collectionId: number,
    userId: number,
    required: 'read' | 'write' | 'owner',
  ) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      include: { members: true },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    const isOwner = collection.ownerId === userId;
    const member = collection.members.find((m) => m.userId === userId);

    const canRead =
      isOwner ||
      member?.permission === Permission.READ ||
      member?.permission === Permission.WRITE;

    const canWrite = isOwner || member?.permission === Permission.WRITE;

    if (required === 'owner' && !isOwner) {
      throw new ForbiddenException('Only owner can perform this action');
    }

    if (required === 'read' && !canRead) {
      throw new ForbiddenException('No permission to read this collection');
    }

    if (required === 'write' && !canWrite) {
      throw new ForbiddenException('No permission to write in this collection');
    }

    return collection;
  }

  async getCollectionIdFromItem(itemId: number): Promise<number> {
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      select: {
        collectionId: true,
      },
    });

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    return item.collectionId;
  }
}