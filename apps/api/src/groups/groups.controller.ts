import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuthUser } from '../auth/types';
import { CreateGroupDto } from './dto/create-group.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { GroupsService } from './groups.service';

@UseGuards(JwtAuthGuard)
@Controller('groups')
export class GroupsController {
  constructor(private readonly groupsService: GroupsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateGroupDto) {
    return this.groupsService.create(user.userId, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.groupsService.list(user.userId);
  }

  @Get(':groupId')
  get(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string) {
    return this.groupsService.get(user.userId, groupId);
  }

  @Get(':groupId/members')
  listMembers(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string) {
    return this.groupsService.listMembers(user.userId, groupId);
  }

  @Post(':groupId/invitations')
  invite(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Body() dto: InviteMemberDto) {
    return this.groupsService.invite(user.userId, groupId, dto);
  }

  @Patch(':groupId/members/:memberUserId')
  updateRole(
    @CurrentUser() user: AuthUser,
    @Param('groupId') groupId: string,
    @Param('memberUserId') memberUserId: string,
    @Body() dto: UpdateMemberRoleDto
  ) {
    return this.groupsService.updateRole(user.userId, groupId, memberUserId, dto);
  }

  @Delete(':groupId/members/:memberUserId')
  remove(@CurrentUser() user: AuthUser, @Param('groupId') groupId: string, @Param('memberUserId') memberUserId: string) {
    return this.groupsService.removeMember(user.userId, groupId, memberUserId);
  }
}
