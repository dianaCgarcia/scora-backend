import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UpsertEvaluationDto } from './dto/upsert-evaluation.dto';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { Collection, Prisma, RatingType } from '@prisma/client';

const MAX_DECIMAL_PLACES = 2;

@Injectable()
export class EvaluationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
  ) {}

  private validateEvaluationType(collection: Collection, dto: UpsertEvaluationDto) {
    if (collection.ratingType === RatingType.SIMPLE) {
      if (dto.simpleRating === undefined || dto.numericRating !== undefined) {
        throw new BadRequestException(
          'This collection only accepts simple ratings (simpleRating: true/false)',
        );
      }
      return;
    }

    // NUMERIC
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

    if (!collection.allowDecimals) {
      if (!Number.isInteger(dto.numericRating)) {
        throw new BadRequestException(
          'This collection does not allow decimal ratings',
        );
      }
    } else {
      const decimalPlaces = this.countDecimalPlaces(dto.numericRating);
      if (decimalPlaces > MAX_DECIMAL_PLACES) {
        throw new BadRequestException(
          `This collection allows at most ${MAX_DECIMAL_PLACES} decimal places`,
        );
      }
    }
  }

  private countDecimalPlaces(value: number): number {
    const text = value.toString();
    const dotIndex = text.indexOf('.');
    return dotIndex === -1 ? 0 : text.length - dotIndex - 1;
  }

  //Upsert de evaluación (clave única userId+itemId) + recálculo de averageScore del ítem.
  async upsert(userId: string, dto: UpsertEvaluationDto) {
    const collectionId = await this.permissions.getCollectionIdFromItem(
      dto.itemId,
    );

    // 'write' = WRITE u OWNER. READ no puede evaluar (punto 3 de la entrevista).
    const collection = await this.permissions.verify(
      collectionId,
      userId,
      'write',
    );

    this.validateEvaluationType(collection, dto);

    return this.prisma.$transaction(async (tx) => {
      const evaluation = await tx.evaluation.upsert({
        where: { userId_itemId: { userId, itemId: dto.itemId } },
        update: {
          simpleRating: dto.simpleRating ?? null,
          numericRating: dto.numericRating ?? null,
          notes: dto.notes,
        },
        create: {
          userId,
          itemId: dto.itemId,
          simpleRating: dto.simpleRating ?? null,
          numericRating: dto.numericRating ?? null,
          notes: dto.notes,
        },
      });

      const averageScore = await this.recalculateAverageScore(
        tx,
        dto.itemId,
        collection.ratingType,
      );

      return { evaluation, averageScore };
    });
  }

  async findAllForItem(itemId: string, userId: string) {
    const collectionId = await this.permissions.getCollectionIdFromItem(itemId);
    await this.permissions.verify(collectionId, userId, 'read');

    return this.prisma.evaluation.findMany({
      where: { itemId },
      include: { user: { select: { id: true, username: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async remove(userId: string, itemId: string) {
    const collectionId = await this.permissions.getCollectionIdFromItem(itemId);
    const collection = await this.permissions.verify(collectionId, userId, 'write');

    const existing = await this.prisma.evaluation.findUnique({
      where: { userId_itemId: { userId, itemId } },
    });

    if (!existing) {
      throw new NotFoundException('Evaluation not found');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.evaluation.delete({
        where: { userId_itemId: { userId, itemId } },
      });

      const averageScore = await this.recalculateAverageScore(
        tx,
        itemId,
        collection.ratingType,
      );

      return { averageScore };
    });
  }

  /**
   * NUMERIC -> promedio de numericRating entre todas las evaluaciones del ítem.
   * SIMPLE  -> % de evaluaciones con simpleRating=true (0-100).
   *
   * ⚠️ La fórmula para SIMPLE es una decisión que tomé por mi cuenta (no está en
   * los docs ni se cubrió en la entrevista): los docs solo definen averageScore
   * con ejemplos numéricos tipo "9.4/10". Confirmame si "% de Likes" es lo que
   * querés mostrar en la UI para colecciones SIMPLE, o preferís otra métrica
   * (ej. total de Likes, o directamente no calcular nada para SIMPLE).
   */
  private async recalculateAverageScore(
    tx: Prisma.TransactionClient,
    itemId: string,
    ratingType: RatingType,
  ): Promise<number | null> {
    let averageScore: number | null;

    if (ratingType === RatingType.NUMERIC) {
      const result = await tx.evaluation.aggregate({
        where: { itemId, numericRating: { not: null } },
        _avg: { numericRating: true },
      });
      averageScore = result._avg.numericRating;
    } else {
      const total = await tx.evaluation.count({ where: { itemId } });
      if (total === 0) {
        averageScore = null;
      } else {
        const likes = await tx.evaluation.count({
          where: { itemId, simpleRating: true },
        });
        averageScore = Math.round((likes / total) * 100 * 100) / 100;
      }
    }

    await tx.item.update({
      where: { id: itemId },
      data: { averageScore },
    });

    return averageScore;
  }
}
