import { IsEnum, IsInt } from "class-validator";
import { Permission } from "@prisma/client";

export class AddMemberDto {
  @IsInt()
  userId!: number;

  @IsEnum(Permission)
  permission!: Permission;
}