import { GroupRole } from '@prisma/client';
import { IsEnum } from 'class-validator';

export class UpdateMemberRoleDto {
  @IsEnum(GroupRole)
  role!: GroupRole;
}
