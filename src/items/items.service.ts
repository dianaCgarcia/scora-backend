import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { PrismaService } from '../prisma/prisma.service';
import { R2Service } from '../common/r2/r2.service';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { DetailFieldValidationService } from '../common/detail-fields/detail-field-validation.service';
import { SORTED_OPTIONS_INCLUDE } from '../common/detail-fields/sorted-options.include';
import { normalizeCatalogText } from '../common/utils/normalize-text.util';

const ITEM_DETAIL_INCLUDE = {
  detailValues: { include: { field: { include: SORTED_OPTIONS_INCLUDE } } },
} as const;

// El listado no trae field.options: el catálogo completo se repetiría en cada
// ítem (con 220 bodegas y 300 vinos son 66.000 opciones). Para eso está
// GET /collections/:id.
const ITEM_LIST_INCLUDE = {
  detailValues: { include: { field: true } },
} as const;

@Injectable()
export class ItemsService {
  private readonly logger = new Logger(ItemsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
    private readonly r2Service: R2Service,
    private readonly detailFieldValidation: DetailFieldValidationService,
  ) {}

  async create(userId: string, dto: CreateItemDto) {
    await this.permissions.verify(dto.collectionId, userId, 'write');

    this.validateImage(dto, dto.collectionId);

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
      include: ITEM_LIST_INCLUDE,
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

    this.validateImage(dto, existingItem.collectionId);

    let updatedItem;
    try {
      updatedItem = await this.prisma.$transaction(async (tx) => {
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

          // Todos los campos recibidos, también los vacíos: mandar un campo
          // opcional vacío borra el valor que tenía.
          const touchedFieldIds = dto.detailValues.map((v) => v.fieldId);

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

    // Recién después de guardar: si el update falla, la imagen vieja sigue en uso.
    if (
      dto.imagePublicId !== undefined &&
      existingItem.imagePublicId &&
      dto.imagePublicId !== existingItem.imagePublicId
    ) {
      await this.deleteImage(existingItem.imagePublicId);
    }

    return updatedItem;
  }

  async remove(itemId: string, userId: string) {
    const existingItem = await this.prisma.item.findUnique({
      where: { id: itemId },
    });

    if (!existingItem) {
      throw new NotFoundException('Item not found');
    }

    await this.permissions.verify(existingItem.collectionId, userId, 'write');

    await this.prisma.item.delete({ where: { id: itemId } });

    if (existingItem.imagePublicId) {
      await this.deleteImage(existingItem.imagePublicId);
    }
  }

  private validateImage(
    dto: { imageUrl?: string | null; imagePublicId?: string | null },
    collectionId: string,
  ) {
    const bothOmitted =
      dto.imageUrl === undefined && dto.imagePublicId === undefined;
    const bothNull = dto.imageUrl === null && dto.imagePublicId === null;
    if (bothOmitted || bothNull) return;

    if (!dto.imageUrl || !dto.imagePublicId) {
      throw new BadRequestException(
        'imageUrl e imagePublicId deben enviarse juntos',
      );
    }

    // La key se usa para borrar el objeto en R2: aceptar una ajena permitiría
    // borrar imágenes de una colección sobre la que no se tiene permiso.
    if (!dto.imagePublicId.startsWith(`items/${collectionId}/`)) {
      throw new BadRequestException(
        'imagePublicId no pertenece a esta colección',
      );
    }
  }

  // La base ya quedó actualizada: si R2 falla, queda un archivo suelto en el
  // bucket, pero la operación del usuario no tiene que responder 500.
  private async deleteImage(key: string) {
    try {
      await this.r2Service.deleteObject(key);
    } catch (error) {
      this.logger.warn(`No se pudo borrar la imagen "${key}" de R2: ${error}`);
    }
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
