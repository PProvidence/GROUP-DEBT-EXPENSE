import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { GroupRole, MembershipStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GroupAccessService } from './group-access.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccessService
  ) {}

  async create(actorId: string, dto: CreateGroupDto) {
    const group = await this.prisma.group.create({
      data: {
        name: dto.name.trim(),
        currency: dto.currency ?? 'NGN',
        createdById: actorId,
        members: {
          create: {
            userId: actorId,
            role: GroupRole.OWNER,
            status: MembershipStatus.ACTIVE,
            joinedAt: new Date()
          }
        }
      },
      include: groupInclude
    });

    return serializeGroup(group);
  }

  async list(actorId: string) {
    const memberships = await this.prisma.groupMember.findMany({
      where: {
        userId: actorId,
        status: MembershipStatus.ACTIVE,
        removedAt: null,
        group: { deletedAt: null }
      },
      include: {
        group: {
          include: {
            members: {
              where: { status: MembershipStatus.ACTIVE },
              select: { id: true }
            }
          }
        }
      },
      orderBy: { updatedAt: 'desc' }
    });

    return memberships.map((membership) => ({
      id: membership.group.id,
      name: membership.group.name,
      currency: membership.group.currency,
      role: membership.role,
      balanceVersion: membership.group.balanceVersion,
      memberCount: membership.group.members.length,
      createdAt: membership.group.createdAt,
      updatedAt: membership.group.updatedAt
    }));
  }

  async get(actorId: string, groupId: string) {
    await this.access.assertActiveMember(groupId, actorId);
    const group = await this.prisma.group.findFirst({
      where: { id: groupId, deletedAt: null },
      include: groupInclude
    });

    if (!group) {
      throw new NotFoundException('Group not found.');
    }

    return serializeGroup(group);
  }

  async listMembers(actorId: string, groupId: string) {
    await this.access.assertActiveMember(groupId, actorId);
    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      include: { user: true },
      orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }]
    });

    return members.map(serializeMember);
  }

  async invite(actorId: string, groupId: string, dto: InviteMemberDto) {
    const email = dto.email.trim().toLowerCase();
    if (dto.role === GroupRole.OWNER) {
      throw new BadRequestException('Invite members as ADMIN or MEMBER. Ownership can be transferred later.');
    }

    const member = await this.prisma.$transaction(async (tx) => {
      await this.access.assertCanManageGroupTx(tx, groupId, actorId);
      const existingUser = await tx.user.findUnique({ where: { email } });

      if (existingUser) {
        return tx.groupMember.upsert({
          where: {
            groupId_userId: {
              groupId,
              userId: existingUser.id
            }
          },
          update: {
            role: dto.role,
            status: MembershipStatus.ACTIVE,
            removedAt: null,
            joinedAt: new Date(),
            invitedEmail: null
          },
          create: {
            groupId,
            userId: existingUser.id,
            role: dto.role,
            status: MembershipStatus.ACTIVE,
            joinedAt: new Date()
          },
          include: { user: true }
        });
      }

      return tx.groupMember.upsert({
        where: {
          groupId_invitedEmail: {
            groupId,
            invitedEmail: email
          }
        },
        update: {
          role: dto.role,
          status: MembershipStatus.INVITED,
          removedAt: null
        },
        create: {
          groupId,
          invitedEmail: email,
          role: dto.role,
          status: MembershipStatus.INVITED
        },
        include: { user: true }
      });
    });

    return serializeMember(member);
  }

  async updateRole(actorId: string, groupId: string, memberUserId: string, dto: UpdateMemberRoleDto) {
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.access.assertCanManageGroupTx(tx, groupId, actorId);
      await this.assertNotRemovingLastOwner(tx, groupId, memberUserId, dto.role);

      return tx.groupMember.update({
        where: {
          groupId_userId: {
            groupId,
            userId: memberUserId
          }
        },
        data: { role: dto.role },
        include: { user: true }
      });
    });

    return serializeMember(updated);
  }

  async removeMember(actorId: string, groupId: string, memberUserId: string) {
    const removed = await this.prisma.$transaction(async (tx) => {
      await this.access.assertCanManageGroupTx(tx, groupId, actorId);
      await this.assertNotRemovingLastOwner(tx, groupId, memberUserId, GroupRole.MEMBER);

      return tx.groupMember.update({
        where: {
          groupId_userId: {
            groupId,
            userId: memberUserId
          }
        },
        data: {
          status: MembershipStatus.REMOVED,
          removedAt: new Date()
        },
        include: { user: true }
      });
    });

    return serializeMember(removed);
  }

  private async assertNotRemovingLastOwner(
    tx: Prisma.TransactionClient,
    groupId: string,
    targetUserId: string,
    nextRole: GroupRole
  ): Promise<void> {
    const target = await tx.groupMember.findUnique({
      where: {
        groupId_userId: {
          groupId,
          userId: targetUserId
        }
      }
    });

    if (!target) {
      throw new NotFoundException('Group member not found.');
    }

    if (target.role !== GroupRole.OWNER || nextRole === GroupRole.OWNER) {
      return;
    }

    const ownerCount = await tx.groupMember.count({
      where: {
        groupId,
        role: GroupRole.OWNER,
        status: MembershipStatus.ACTIVE,
        removedAt: null
      }
    });

    if (ownerCount <= 1) {
      throw new BadRequestException('A group must keep at least one active owner.');
    }
  }
}

const groupInclude = {
  createdBy: true,
  members: {
    include: { user: true },
    orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }]
  }
} satisfies Prisma.GroupInclude;

type GroupWithMembers = Prisma.GroupGetPayload<{ include: typeof groupInclude }>;
type MemberWithUser = Prisma.GroupMemberGetPayload<{ include: { user: true } }>;

function serializeGroup(group: GroupWithMembers) {
  return {
    id: group.id,
    name: group.name,
    currency: group.currency,
    balanceVersion: group.balanceVersion,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    createdBy: {
      id: group.createdBy.id,
      email: group.createdBy.email,
      name: group.createdBy.name
    },
    members: group.members.map(serializeMember)
  };
}

function serializeMember(member: MemberWithUser) {
  return {
    id: member.id,
    groupId: member.groupId,
    userId: member.userId,
    invitedEmail: member.invitedEmail,
    role: member.role,
    status: member.status,
    joinedAt: member.joinedAt,
    removedAt: member.removedAt,
    user: member.user
      ? {
          id: member.user.id,
          email: member.user.email,
          name: member.user.name,
          avatarUrl: member.user.avatarUrl
        }
      : null
  };
}
