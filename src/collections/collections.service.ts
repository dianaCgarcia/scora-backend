import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Permission, RatingType } from '@prisma/client';
import { UpdateCollectionDto } from './dto/update-collection.dto';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';

@Injectable()
export class CollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
  ) {}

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
  async create(data: {
    ownerId: number;
    name: string;
    ratingType: RatingType;
    numericMin?: number;
    numericMax?: number;
    allowDecimals?: boolean;
  }) {
    if (data.ratingType === RatingType.NUMERIC) {
      if (data.numericMin === undefined || data.numericMax === undefined || data.allowDecimals === undefined) {
        throw new ForbiddenException(
          'numericMin, numericMax, and allowDecimals are required for numeric ratings',
        );
      }

      if (data.numericMin >= data.numericMax) {
        throw new ForbiddenException(
          'numericMin must be less than numericMax',
        );
      }
    }

    if (data.ratingType === RatingType.SIMPLE) {
      data.numericMin = undefined;
      data.numericMax = undefined;
      data.allowDecimals = undefined;
    }
    
    return this.prisma.collection.create({
      data: {
        name: data.name,
        ratingType: data.ratingType,
        numericMin: data.numericMin,
        numericMax: data.numericMax,
        allowDecimals: data.allowDecimals,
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

    await this.permissions.verify(collectionId, userId, 'read');

    const isOwner = collection.ownerId === userId;
    const member = collection.members.find(m => m.userId === userId);

    const role = isOwner ? 'OWNER' : member?.permission;

    return { ...collection, role };
  }

  //Create a new member for a collection with the specified permission, only if the requester has the necessary permissions
  async addMember(data: {
    collectionId: number;
    requesterId: number;
    userId: number;
    permission: Permission;
  }) {
    const { collectionId, requesterId, userId, permission } = data;

    await this.permissions.verify(collectionId, requesterId, 'write');

    return this.createMember(collectionId, userId, permission);
  }

  //Update collection name and rating configuration, only if the requester has the necessary permissions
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

    await this.permissions.verify(collectionId, userId, 'write');

    const nextRatingType = dto.ratingType ?? collection.ratingType;
    let numericMin = dto.numericMin ?? collection.numericMin ?? undefined;
    let numericMax = dto.numericMax ?? collection.numericMax ?? undefined;
    let allowDecimals = dto.allowDecimals ?? collection.allowDecimals ?? undefined;

    if (nextRatingType === RatingType.NUMERIC) {
      if (
        numericMin === undefined ||
        numericMax === undefined ||
        allowDecimals === undefined
      ) {
        throw new ForbiddenException(
          'numericMin, numericMax, and allowDecimals are required for numeric ratings',
        );
      }

      if (numericMin >= numericMax) {
        throw new ForbiddenException(
          'numericMin must be less than numericMax',
        );
      }
    }

    if (nextRatingType === RatingType.SIMPLE) {
      numericMin = undefined;
      numericMax = undefined;
      allowDecimals = undefined;
    }

    return this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        name: dto.name,
        ratingType: nextRatingType,
        numericMin,
        numericMax,
        allowDecimals,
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

    await this.permissions.verify(collectionId, userId, 'owner');
    
    await this.prisma.collection.delete({
      where: { id: collectionId },
    });
  }
}
