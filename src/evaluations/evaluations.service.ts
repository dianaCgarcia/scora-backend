import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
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

  private validateEvaluationType(
    collection: any,
    dto: CreateEvaluationDto | UpdateEvaluationDto,
  ) {
    if (collection.ratingType === 'SIMPLE') {
      if (dto.simpleRating === undefined || dto.numericRating !== undefined) {
        throw new BadRequestException(
          'This collection only accepts simple ratings',
        );
      }
      return;
    }

    if (dto.numericRating === undefined || dto.simpleRating !== undefined) {
      throw new BadRequestException(
        'This collection only accepts numeric ratings',
      );
    }

    if (
      collection.numericMin !== null &&
      dto.numericRating < collection.numericMin
    ) {
      throw new BadRequestException(
        `Minimum allowed rating is ${collection.numericMin}`,
      );
    }

    if (
      collection.numericMax !== null &&
      dto.numericRating > collection.numericMax
    ) {
      throw new BadRequestException(
        `Maximum allowed rating is ${collection.numericMax}`,
      );
    }

    if (!collection.allowDecimals && !Number.isInteger(dto.numericRating)) {
      throw new BadRequestException(
        'This collection does not allow decimal ratings',
      );
    }
  }

  async create(
    dto: CreateEvaluationDto,
    userId: number,
    itemId: number
  ) {
   
  const collectionId = await this.permissions.getCollectionIdFromItem(itemId);

  const collection = await this.permissions.verify(
    collectionId,
    userId,
    'write',
  );
  
  this.validateEvaluationType(collection, dto);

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

    const collection = await this.permissions.verify(
      collectionId,
      userId,
      'write'
    );

    this.validateEvaluationType(collection, dto);

    return await this.prisma.evaluation.update({
      where: { 
        userId_itemId: {
          userId,
          itemId,
        },
      },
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
      where: { 
        userId_itemId: {
          userId,
          itemId,
        },
      },
    });
  }
}
