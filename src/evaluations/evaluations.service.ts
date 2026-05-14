import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateEvaluationDto } from './dto/create-evaluation.dto';
import { UpdateEvaluationDto } from './dto/update-evaluation.dto';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EvaluationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
  ) {}

  async create(
    dto: CreateEvaluationDto,
    userId: number,
    itemId: number
  ) {
   
  const collectionId =
  await this.permissions.getCollectionIdFromItem(itemId);

  await this.permissions.verify(collectionId, userId, 'write');

    return this.prisma.evaluation.create({
      data: {
        simpleRating: dto.simpleRating,
        numericRating: dto.numericRating,
        notes: dto.notes,
        item: {
          connect: { id: itemId },
        },
        user: {
          connect: { id: userId },
        },
      },
    });
  }

  async update(
    itemId: number, 
    dto: UpdateEvaluationDto, 
    userId: number
  ) {
    const collectionId = await this.permissions.getCollectionIdFromItem(itemId);

    await this.permissions.verify(collectionId, userId, 'write');

    return await this.prisma.evaluation.update({
      where: { id: itemId },
      data: {
        simpleRating: dto.simpleRating,
        numericRating: dto.numericRating,
        notes: dto.notes,
      },
    });
  }

  async remove(
    itemId: number,
    userId: number
  ) {
    const collectionId = await this.permissions.getCollectionIdFromItem(itemId);

    await this.permissions.verify(collectionId, userId, 'write');

    return await this.prisma.evaluation.delete({
      where: { id: itemId },
    });
  }
}
