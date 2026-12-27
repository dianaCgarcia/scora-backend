import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { PrismaService } from '../prisma/prisma.service';
import { R2Service } from '../common/r2/r2.service';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { DetailFieldValidationService } from '../common/detail-fields/detail-field-validation.service';
import { normalizeCatalogText } from '../common/utils/normalize-text.util';

const ITEM_DETAIL_INCLUDE = {
  detailValues: { include: { field: { include: { options: true } } } },
} as const;

@Injectable()
export class ItemsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
    private readonly r2Service: R2Service,
    private readonly detailFieldValidation: DetailFieldValidationService,
  ) {}

  async create(userId: string, dto: CreateItemDto) {
    await this.permissions.verify(dto.collectionId, userId, 'write');

    if ((dto.imageUrl && !dto.imagePublicId) || (!dto.imageUrl && dto.imagePublicId)) {
      throw new BadRequestException('Invalid image data');
    }

    const normalizedName = normalizeCatalogText(dto.name);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const fields = await tx.detailField.findMany({
          where: { collectionId: dto.collectionId },
          include: { options: true },
        });

        const builtValues = await this.detailFieldValidation.buildValues(
          tx,
          fields,
          dto.detailValues ?? [],
          'create',
        );

        const item = await tx.item.create({
          data: {
            name: normalizedName,
            imageUrl: dto.imageUrl,
            imagePublicId: dto.imagePublicId,
            collectionId: dto.collectionId,
          },
        });

        if (builtValues.length > 0) {
          await tx.detailValue.createMany({
            data: builtValues.map((v) => ({ ...v, itemId: item.id })),
          });
        }

        return tx.item.findUniqueOrThrow({
          where: { id: item.id },
          include: ITEM_DETAIL_INCLUDE,
        });
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Item name already exists in this collection');
      }
      throw error;
    }
  }

  async findAll(collectionId: string, userId: string) {
    await this.permissions.verify(collectionId, userId, 'read');

    return this.prisma.item.findMany({
      where: { collectionId },
      orderBy: { createdAt: 'desc' },
      include: ITEM_DETAIL_INCLUDE,
    });
  }

  async findOne(itemId: string, userId: string) {
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      include: {
        ...ITEM_DETAIL_INCLUDE,
        evaluations: true,
      },
    });

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    await this.permissions.verify(item.collectionId, userId, 'read');

    const userEvaluation = item.evaluations.find((e) => e.userId === userId);

    return { ...item, userEvaluation };
  }

  async update(itemId: string, userId: string, dto: UpdateItemDto) {
    const existingItem = await this.prisma.item.findUnique({
      where: { id: itemId },
    });

    if (!existingItem) {
      throw new NotFoundException('Item not found');
    }

    await this.permissions.verify(existingItem.collectionId, userId, 'write');

    if (
      dto.imagePublicId &&
      existingItem.imagePublicId &&
      dto.imagePublicId !== existingItem.imagePublicId
    ) {
      await this.r2Service.deleteObject(existingItem.imagePublicId);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        if (dto.detailValues && dto.detailValues.length > 0) {
          const fields = await tx.detailField.findMany({
            where: { collectionId: existingItem.collectionId },
            include: { options: true },
          });

          const builtValues = await this.detailFieldValidation.buildValues(
            tx,
            fields,
            dto.detailValues,
            'update',
          );

          const touchedFieldIds = builtValues.map((v) => v.fieldId);

          await tx.detailValue.deleteMany({
            where: { itemId, fieldId: { in: touchedFieldIds } },
          });

          if (builtValues.length > 0) {
            await tx.detailValue.createMany({
              data: builtValues.map((v) => ({ ...v, itemId })),
            });
          }
        }

        await tx.item.update({
          where: { id: itemId },
          data: {
            name: dto.name !== undefined ? normalizeCatalogText(dto.name) : undefined,
            imageUrl: dto.imageUrl,
            imagePublicId: dto.imagePublicId,
          },
        });

        return tx.item.findUniqueOrThrow({
          where: { id: itemId },
          include: ITEM_DETAIL_INCLUDE,
        });
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException('Item name already exists in this collection');
      }
      throw error;
    }
  }

  async remove(itemId: string, userId: string) {
    const existingItem = await this.prisma.item.findUnique({
      where: { id: itemId },
    });

    if (!existingItem) {
      throw new NotFoundException('Item not found');
    }

    await this.permissions.verify(existingItem.collectionId, userId, 'write');

    if (existingItem.imagePublicId) {
      await this.r2Service.deleteObject(existingItem.imagePublicId);
    }

    await this.prisma.item.delete({ where: { id: itemId } });
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code: string }).code === 'P2002'
    );
  }
}
