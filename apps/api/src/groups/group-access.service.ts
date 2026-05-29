import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { GroupMember, GroupRole, MembershipStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type DbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class GroupAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async assertActiveMember(groupId: string, userId: string): Promise<GroupMember> {
    return this.assertActiveMemberTx(this.prisma, groupId, userId);
  }

  async assertActiveMemberTx(db: DbClient, groupId: string, userId: string): Promise<GroupMember> {
    const member = await db.groupMember.findFirst({
      where: {
        groupId,
        userId,
        status: MembershipStatus.ACTIVE,
        removedAt: null,
        group: { deletedAt: null }
      }
    });

    if (!member) {
      throw new ForbiddenException('You do not have access to this group.');
    }

    return member;
  }

  async assertCanManageGroupTx(db: DbClient, groupId: string, userId: string): Promise<GroupMember> {
    const member = await this.assertActiveMemberTx(db, groupId, userId);
    if (member.role !== GroupRole.OWNER && member.role !== GroupRole.ADMIN) {
      throw new ForbiddenException('You do not have permission to manage this group.');
    }
    return member;
  }

  async assertUsersAreActiveMembersTx(db: DbClient, groupId: string, userIds: readonly string[]): Promise<void> {
    const uniqueUserIds = [...new Set(userIds)];
    const members = await db.groupMember.findMany({
      where: {
        groupId,
        userId: { in: uniqueUserIds },
        status: MembershipStatus.ACTIVE,
        removedAt: null
      },
      select: { userId: true }
    });

    const activeUserIds = new Set(members.map((member) => member.userId));
    const missing = uniqueUserIds.filter((userId) => !activeUserIds.has(userId));
    if (missing.length > 0) {
      throw new BadRequestException(`Users are not active group members: ${missing.join(', ')}`);
    }
  }
}
