import { IsEmail, IsEnum } from 'class-validator';
import { Permission } from '@prisma/client';

export class AddMemberDto {
  @IsEmail()
  email!: string;

  @IsEnum(Permission)
  permission!: Permission;
}
