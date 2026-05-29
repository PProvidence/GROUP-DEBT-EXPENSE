import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ExpenseLedgerEntry,
  NetBalance,
  SettlementLedgerEntry,
  computeNetBalances
} from '@group-expense/domain';
import { ExpenseStatus, Prisma, SettlementStatus } from '@prisma/client';
import { decimalToMinor } from '../common/prisma-money';
import { PrismaService } from '../prisma/prisma.service';

type DbClient = PrismaService | Prisma.TransactionClient;

export interface LoadedLedger {
  group: {
    id: string;
    currency: string;
    balanceVersion: number;
  };
  balances: NetBalance[];
  expenseCount: number;
  settlementCount: number;
}

@Injectable()
export class LedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async loadGroupLedger(groupId: string, db: DbClient = this.prisma): Promise<LoadedLedger> {
    const group = await db.group.findFirst({
      where: { id: groupId, deletedAt: null },
      select: { id: true, currency: true, balanceVersion: true }
    });

    if (!group) {
      throw new NotFoundException('Group not found.');
    }

    const members = await db.groupMember.findMany({
      where: {
        groupId,
        status: 'ACTIVE',
        removedAt: null,
        userId: { not: null }
      },
      select: { userId: true }
    });

    const expenses = await db.expense.findMany({
      where: { groupId, status: ExpenseStatus.ACTIVE },
      include: { splits: true }
    });

    const settlements = await db.settlement.findMany({
      where: { groupId, status: SettlementStatus.COMPLETED }
    });

    const ledgerExpenses: ExpenseLedgerEntry[] = expenses.map((expense) => ({
      id: expense.id,
      payerId: expense.payerId,
      amountMinor: decimalToMinor(expense.amount),
      splits: expense.splits.map((split) => ({
        userId: split.userId,
        amountMinor: decimalToMinor(split.amount)
      }))
    }));

    const ledgerSettlements: SettlementLedgerEntry[] = settlements.map((settlement) => ({
      id: settlement.id,
      payerId: settlement.payerId,
      receiverId: settlement.receiverId,
      amountMinor: decimalToMinor(settlement.amount)
    }));

    return {
      group,
      balances: computeNetBalances(
        members.map((member) => member.userId).filter((userId): userId is string => Boolean(userId)),
        ledgerExpenses,
        ledgerSettlements
      ),
      expenseCount: expenses.length,
      settlementCount: settlements.length
    };
  }
}
