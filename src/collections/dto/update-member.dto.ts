import { IsEnum } from 'class-validator';
import { Permission } from '@prisma/client';

export class UpdateMemberDto {
  @IsEnum(Permission)
  permission!: Permission;
}
