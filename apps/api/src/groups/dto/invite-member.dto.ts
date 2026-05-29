import { GroupRole } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, MaxLength } from 'class-validator';

export class InviteMemberDto {
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @IsOptional()
  @IsEnum(GroupRole)
  role: GroupRole = GroupRole.MEMBER;
}
