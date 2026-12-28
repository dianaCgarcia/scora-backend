import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Permission, Prisma, RatingType } from '@prisma/client';
import { CreateCollectionDto } from './dto/create-collection.dto';
import { UpdateCollectionDto } from './dto/update-collection.dto';
import { CreateDetailFieldDto } from './dto/create-detail-field.dto';
import { CollectionPermissionsService } from '../common/permissions/collection-permissions.service';
import { SORTED_OPTIONS_INCLUDE } from '../common/detail-fields/sorted-options.include';
import { UsersService } from '../users/users.service';
import {
  normalizeCatalogArray,
  normalizeCatalogText,
} from '../common/utils/normalize-text.util';

@Injectable()
export class CollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: CollectionPermissionsService,
    private readonly usersService: UsersService,
  ) {}

  private validateNumericConfig(data: {
    ratingType: RatingType;
    numericMin?: number | null;
    numericMax?: number | null;
    allowDecimals?: boolean | null;
  }) {
    if (data.ratingType !== RatingType.NUMERIC) return;

    if (
      data.numericMin == null ||
      data.numericMax == null ||
      data.allowDecimals == null
    ) {
      throw new BadRequestException(
        'numericMin, numericMax, and allowDecimals are required for numeric ratings',
      );
    }

    if (data.numericMin >= data.numericMax) {
      throw new BadRequestException('numericMin must be less than numericMax');
    }
  }

  //Create a new collection, with its optional initial detailFields
  async create(data: CreateCollectionDto & { ownerId: string }) {
    this.validateNumericConfig(data);

    const numericMin = data.ratingType === RatingType.NUMERIC ? data.numericMin : undefined;
    const numericMax = data.ratingType === RatingType.NUMERIC ? data.numericMax : undefined;
    const allowDecimals = data.ratingType === RatingType.NUMERIC ? data.allowDecimals : undefined;

    return this.prisma.collection.create({
      data: {
        name: normalizeCatalogText(data.name),
        description: data.description,
        ratingType: data.ratingType,
        numericMin,
        numericMax,
        allowDecimals,
        owner: { connect: { id: data.ownerId } },
        detailFields: data.detailFields
          ? {
              create: data.detailFields.map((fieldDto) => ({
                name: fieldDto.name,
                type: fieldDto.type,
                required: fieldDto.required ?? false,
                options: fieldDto.options
                  ? {
                      create: normalizeCatalogArray(fieldDto.options).map(
                        (value) => ({ value }),
                      ),
                    }
                  : undefined,
              })),
            }
          : undefined,
      },
      include: { detailFields: { include: SORTED_OPTIONS_INCLUDE } },
    });
  }

  //Find all collections for a user, including those they own and those they are a member of
  async findAllForUser(userId: string) {
    const ownedCollections = await this.prisma.collection.findMany({
      where: { ownerId: userId },
      include: { _count: { select: { items: true } } },
    });

    const memberCollections = await this.prisma.collectionMember.findMany({
      where: { userId },
      include: {
        collection: { include: { _count: { select: { items: true } } } },
      },
    });

    return [
      ...ownedCollections.map((c) => ({
        ...c,
        itemCount: c._count.items,
        role: 'OWNER' as const,
      })),
      ...memberCollections.map((m) => ({
        ...m.collection,
        itemCount: m.collection._count.items,
        role: m.permission,
      })),
    ];
  }

  //Find a specific collection by ID, including members, detailFields y el rol del requester
  async findOne(collectionId: string, userId: string) {
    await this.permissions.verify(collectionId, userId, 'read');

    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      include: {
        owner: { select: { id: true, email: true, username: true } },
        members: {
          include: {
            user: { select: { id: true, email: true, username: true } },
          },
        },
        detailFields: { include: SORTED_OPTIONS_INCLUDE },
      },
    });

    if (!collection) {
      throw new NotFoundException('Collection not found');
    }

    const isOwner = collection.ownerId === userId;
    const member = collection.members.find((m) => m.userId === userId);
    const currentUserPermission = isOwner ? 'OWNER' : member?.permission;

    return { ...collection, currentUserPermission };
  }

  //Invite a member by email. Requires OWNER. El email debe pertenecer a un usuario ya registrado.
  async addMember(data: {
    collectionId: string;
    requesterId: string;
    email: string;
    permission: Permission;
  }) {
    const { collectionId, requesterId, email, permission } = data;

    await this.permissions.verify(collectionId, requesterId, 'owner');

    const invitedUser = await this.usersService.findByEmail(email);
    if (!invitedUser) {
      throw new BadRequestException(
        'No existe ningún usuario registrado con ese email',
      );
    }

    if (invitedUser.id === requesterId) {
      throw new BadRequestException('No podés invitarte a vos mismo');
    }

    try {
      return await this.prisma.collectionMember.create({
        data: { collectionId, userId: invitedUser.id, permission },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'Ese usuario ya es miembro de la colección',
        );
      }
      throw error;
    }
  }

  //Cambiar el permiso de un miembro. Solo OWNER.
  async updateMember(
    collectionId: string,
    requesterId: string,
    memberUserId: string,
    permission: Permission,
  ) {
    await this.permissions.verify(collectionId, requesterId, 'owner');
    const member = await this.findMemberOrFail(collectionId, memberUserId);

    return this.prisma.collectionMember.update({
      where: { id: member.id },
      data: { permission },
    });
  }

  //Quitar a un miembro. Solo OWNER. Sus evaluaciones se conservan y siguen
  //contando en el averageScore de los ítems.
  async removeMember(
    collectionId: string,
    requesterId: string,
    memberUserId: string,
  ) {
    await this.permissions.verify(collectionId, requesterId, 'owner');
    const member = await this.findMemberOrFail(collectionId, memberUserId);

    await this.prisma.collectionMember.delete({ where: { id: member.id } });
  }

  private async findMemberOrFail(collectionId: string, userId: string) {
    const member = await this.prisma.collectionMember.findUnique({
      where: { userId_collectionId: { userId, collectionId } },
    });

    if (!member) {
      throw new NotFoundException('Member not found in this collection');
    }

    return member;
  }

  //Update collection. ratingType/numericMin/numericMax/allowDecimals son inmutables
  //una vez que la colección tiene al menos una evaluación registrada.
  async update(collectionId: string, userId: string, dto: UpdateCollectionDto) {
    const collection = await this.permissions.verify(
      collectionId,
      userId,
      'owner',
    );

    const changesRatingConfig =
      dto.ratingType !== undefined ||
      dto.numericMin !== undefined ||
      dto.numericMax !== undefined ||
      dto.allowDecimals !== undefined;

    if (changesRatingConfig) {
      const evaluationCount = await this.prisma.evaluation.count({
        where: { item: { collectionId } },
      });

      if (evaluationCount > 0) {
        throw new BadRequestException(
          'No se puede modificar el motor de evaluación (ratingType, numericMin, numericMax, allowDecimals) de una colección que ya tiene evaluaciones registradas',
        );
      }
    }

    const nextRatingType = dto.ratingType ?? collection.ratingType;
    let numericMin = dto.numericMin ?? collection.numericMin;
    let numericMax = dto.numericMax ?? collection.numericMax;
    let allowDecimals = dto.allowDecimals ?? collection.allowDecimals;

    this.validateNumericConfig({
      ratingType: nextRatingType,
      numericMin,
      numericMax,
      allowDecimals,
    });

    if (nextRatingType === RatingType.SIMPLE) {
      // null y no undefined: para Prisma, undefined significa "no tocar" y
      // el rango viejo quedaba guardado en una colección SIMPLE.
      numericMin = null;
      numericMax = null;
      allowDecimals = null;
    }

    return this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        name: dto.name !== undefined ? normalizeCatalogText(dto.name) : undefined,
        description: dto.description,
        ratingType: nextRatingType,
        numericMin,
        numericMax,
        allowDecimals,
      },
    });
  }

  //Delete a collection (cascade total). Solo OWNER.
  async remove(collectionId: string, userId: string) {
    await this.permissions.verify(collectionId, userId, 'owner');

    await this.prisma.collection.delete({ where: { id: collectionId } });
  }

  //Agregar un DetailField nuevo. Solo OWNER. Si required=true, la colección no
  //puede tener ítems todavía (evita ítems existentes con un campo obligatorio vacío).
  async addDetailField(
    collectionId: string,
    userId: string,
    dto: CreateDetailFieldDto,
  ) {
    await this.permissions.verify(collectionId, userId, 'owner');

    if (dto.required) {
      const itemCount = await this.prisma.item.count({
        where: { collectionId },
      });

      if (itemCount > 0) {
        throw new BadRequestException(
          'No se puede agregar un campo obligatorio a una colección que ya tiene ítems. Agregalo como opcional.',
        );
      }
    }

    return this.prisma.detailField.create({
      data: {
        name: dto.name,
        type: dto.type,
        required: dto.required ?? false,
        collectionId,
        options: dto.options
          ? { create: normalizeCatalogArray(dto.options).map((value) => ({ value })) }
          : undefined,
      },
      include: SORTED_OPTIONS_INCLUDE,
    });
  }

  //Eliminar un DetailField (cascade: borra sus DetailValue y DetailOption). Solo OWNER.
  //El frontend es responsable de advertir al usuario antes de llamar a este endpoint.
  async removeDetailField(
    collectionId: string,
    userId: string,
    fieldId: string,
  ) {
    await this.permissions.verify(collectionId, userId, 'owner');

    const field = await this.prisma.detailField.findFirst({
      where: { id: fieldId, collectionId },
    });

    if (!field) {
      throw new NotFoundException('DetailField not found in this collection');
    }

    await this.prisma.detailField.delete({ where: { id: fieldId } });
  }
}
