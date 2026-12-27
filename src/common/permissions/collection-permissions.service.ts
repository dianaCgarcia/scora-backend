import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { Permission } from '@prisma/client';

/**
 * Matriz de permisos (docs/04 corregida por docs/08_FASE1_BACKEND_DECISIONS.md, punto 3):
 *   READ  -> solo consulta (colección, ítems, evaluaciones). NO puede evaluar.
 *   WRITE -> READ + crear/editar/eliminar ítems + crear/editar su propia evaluación.
 *   OWNER -> WRITE + invitar/gestionar miembros + editar config de colección +
 *            agregar/eliminar DetailFields + eliminar la colección.
 */
@Injectable()
export class CollectionPermissionsService {
  constructor(private prisma: PrismaService) {}

  async verify(
    collectionId: string,
    userId: string,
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
      throw new ForbiddenException('Only the owner can perform this action');
    }

    if (required === 'read' && !canRead) {
      throw new ForbiddenException('No permission to read this collection');
    }

    if (required === 'write' && !canWrite) {
      throw new ForbiddenException(
        'No permission to write in this collection',
      );
    }

    return collection;
  }

  async getCollectionIdFromItem(itemId: string): Promise<string> {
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
