import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Permission } from '@prisma/client';
import { UpdateCollectionDto } from './dto/update-collection.dto';

@Injectable()
export class CollectionsService {
  constructor(private readonly prisma: PrismaService) {}

  //Create a new member for a collection with the specified permission
  private async createMember(
    collectionId: number,
    userId: number,
    permission: Permission,
  ) {
    return this.prisma.collectionMember.create({
      data: {
        collectionId,
        userId,
        permission,
      },
    });
  }

  //Create a new collection
  async create(data: { ownerId: number; name: string; ratingType: any }) {
    return this.prisma.collection.create({
      data: {
        name: data.name,
        ratingType: data.ratingType,
        owner: {
          connect: { id: data.ownerId },
        },
      },
    });
  }

  //Find all collections for a user, including those they own and those they are a member of
  async findAllForUser(userId: number) {
    const ownedCollections = await this.prisma.collection.findMany({
      where: {
        ownerId: userId,
      },
      select: {
        id: true,
        name: true,
      },
    });

    const memberCollections = await this.prisma.collectionMember.findMany({
      where: {
        userId,
      },
      include: {
        collection: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return [
      ...ownedCollections.map((c) => ({
        id: c.id,
        name: c.name,
        role: 'OWNER',
      })),
      ...memberCollections.map((m) => ({
        id: m.collection.id,
        name: m.collection.name,
        role: m.permission,
      })),
    ];
  }

  //Find a specific collection by ID, including its members and their permissions, only if the requester has access to it
  async findOne(collectionId: number, userId: number) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      include: {
        owner: { select: { id: true, email: true } },
        members: {
          include: {
            user: { select: { id: true, email: true } },
          },
        },
      },
    });

    if (!collection) return null;

    if (collection.ownerId === userId) {
      return { ...collection, role: 'OWNER' };
    }

    const member = collection.members.find(
      (m) => m.userId === userId,
    );

    if (!member) {
      throw new ForbiddenException('You do not have access to this collection');
    }

    return { ...collection, role: member.permission };
  }

  //Create a new member for a collection with the specified permission, only if the requester has the necessary permissions
  async addMember(data: {
    collectionId: number;
    requesterId: number;
    userId: number;
    permission: Permission;
  }) {
    const { collectionId, requesterId, userId, permission } = data;

    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      include: {
        members: true,
      },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    // OWNER
    if (collection.ownerId === requesterId) {
      return this.createMember(collectionId, userId, permission);
    }

    // MEMBER WITH WRITE
    const requesterMembership = collection.members.find(
      (m) => m.userId === requesterId,
    );

    if (!requesterMembership || requesterMembership.permission !== Permission.WRITE) {
      throw new ForbiddenException('You do not have permission to add members');
    }

    return this.createMember(collectionId, userId, permission);
  }

  //Update collection name, only if the requester has the necessary permissions
  async update(
    collectionId: number,
    userId: number,
    dto: UpdateCollectionDto,
  ) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      include: { members: true },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    if (collection.ownerId !== userId) {
      const member = collection.members.find(
        (m) => m.userId === userId && m.permission === Permission.WRITE,
      );

      if (!member) {
        throw new ForbiddenException('You cannot update this collection');
      }
    }

    return this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        name: dto.name,
      },
    });
  }

  //Delete a collection, only if the requester is the owner
  async remove(collectionId: number, userId: number) {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    if (collection.ownerId !== userId) {
      throw new ForbiddenException('Only owner can delete the collection');
    }

    await this.prisma.collection.delete({
      where: { id: collectionId },
    });
  }
}
