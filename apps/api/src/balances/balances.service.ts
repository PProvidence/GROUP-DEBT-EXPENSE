import { Injectable } from '@nestjs/common';
import { formatMinorToMoney, simplifyDebts } from '@group-expense/domain';
import { PrismaService } from '../prisma/prisma.service';
import { GroupAccessService } from '../groups/group-access.service';
import { LedgerService, LoadedLedger } from './ledger.service';

@Injectable()
export class BalancesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccessService,
    private readonly ledger: LedgerService
  ) {}

  async getBalances(actorId: string, groupId: string) {
    await this.access.assertActiveMember(groupId, actorId);
    const ledger = await this.ledger.loadGroupLedger(groupId);
    return this.hydrateBalances(groupId, ledger);
  }

  async getSimplifiedSettlements(actorId: string, groupId: string) {
    await this.access.assertActiveMember(groupId, actorId);
    const ledger = await this.ledger.loadGroupLedger(groupId);
    const userProfiles = await this.getUserProfiles(ledger.balances.map((balance) => balance.userId));

    return {
      groupId,
      currency: ledger.group.currency,
      balanceVersion: ledger.group.balanceVersion,
      generatedAt: new Date().toISOString(),
      settlements: simplifyDebts(ledger.balances).map((settlement) => ({
        fromUserId: settlement.fromUserId,
        toUserId: settlement.toUserId,
        amount: formatMinorToMoney(settlement.amountMinor),
        from: userProfiles.get(settlement.fromUserId) ?? null,
        to: userProfiles.get(settlement.toUserId) ?? null
      }))
    };
  }

  private async hydrateBalances(groupId: string, ledger: LoadedLedger) {
    const userIds = ledger.balances.map((balance) => balance.userId);
    const [users, memberships] = await Promise.all([
      this.getUserProfiles(userIds),
      this.prisma.groupMember.findMany({
        where: { groupId, userId: { in: userIds } },
        select: { userId: true, role: true, status: true }
      })
    ]);
    const membershipByUserId = new Map(memberships.map((membership) => [membership.userId, membership]));
    const totalCreditMinor = ledger.balances
      .filter((balance) => balance.amountMinor > 0n)
      .reduce((total, balance) => total + balance.amountMinor, 0n);
    const totalDebtMinor = ledger.balances
      .filter((balance) => balance.amountMinor < 0n)
      .reduce((total, balance) => total + balance.amountMinor, 0n);

    return {
      groupId,
      currency: ledger.group.currency,
      balanceVersion: ledger.group.balanceVersion,
      generatedAt: new Date().toISOString(),
      expenseCount: ledger.expenseCount,
      settlementCount: ledger.settlementCount,
      totalCredit: formatMinorToMoney(totalCreditMinor),
      totalDebt: formatMinorToMoney(totalDebtMinor),
      balances: ledger.balances.map((balance) => ({
        userId: balance.userId,
        amount: formatMinorToMoney(balance.amountMinor),
        state: balance.amountMinor > 0n ? 'OWED' : balance.amountMinor < 0n ? 'OWES' : 'SETTLED',
        user: users.get(balance.userId) ?? null,
        membership: membershipByUserId.get(balance.userId) ?? null
      }))
    };
  }

  private async getUserProfiles(userIds: string[]) {
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(userIds)] } },
      select: { id: true, email: true, name: true, avatarUrl: true }
    });

    return new Map(users.map((user) => [user.id, user]));
  }
}
