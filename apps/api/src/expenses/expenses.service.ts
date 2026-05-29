import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  CalculatedSplit,
  MoneyError,
  SplitValidationError,
  buildExpenseSplits,
  formatMinorToMoney,
  parseMoneyToMinor
} from '@group-expense/domain';
import { ExpenseStatus, Prisma } from '@prisma/client';
import { PaginationDto } from '../common/pagination.dto';
import { decimalToMinor, minorToDecimal } from '../common/prisma-money';
import { GroupAccessService } from '../groups/group-access.service';
import { lockGroupForFinancialMutation } from '../prisma/group-lock';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExpenseDto } from './dto/create-expense.dto';

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccessService
  ) {}

  async list(actorId: string, groupId: string, pagination: PaginationDto) {
    await this.access.assertActiveMember(groupId, actorId);
    const skip = (pagination.page - 1) * pagination.pageSize;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.expense.findMany({
        where: { groupId, status: ExpenseStatus.ACTIVE },
        include: expenseInclude,
        orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: pagination.pageSize
      }),
      this.prisma.expense.count({
        where: { groupId, status: ExpenseStatus.ACTIVE }
      })
    ]);

    return {
      items: items.map(serializeExpense),
      page: pagination.page,
      pageSize: pagination.pageSize,
      total
    };
  }

  async create(actorId: string, groupId: string, dto: CreateExpenseDto) {
    return this.prisma.$transaction(
      async (tx) => {
        await lockGroupForFinancialMutation(tx, groupId);
        await this.access.assertActiveMemberTx(tx, groupId, actorId);
        const group = await tx.group.findUniqueOrThrow({
          where: { id: groupId },
          select: { currency: true }
        });
        const expense = await this.createExpenseRecordTx(tx, actorId, groupId, group.currency, dto);
        await tx.group.update({
          where: { id: groupId },
          data: { balanceVersion: { increment: 1 } }
        });
        return serializeExpense(expense);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }

  async replace(actorId: string, groupId: string, expenseId: string, dto: CreateExpenseDto) {
    return this.prisma.$transaction(
      async (tx) => {
        await lockGroupForFinancialMutation(tx, groupId);
        await this.access.assertActiveMemberTx(tx, groupId, actorId);
        const previous = await tx.expense.findFirst({
          where: { id: expenseId, groupId, status: ExpenseStatus.ACTIVE },
          select: { id: true, metadata: true, currency: true }
        });

        if (!previous) {
          throw new NotFoundException('Expense not found.');
        }

        await tx.expense.update({
          where: { id: expenseId },
          data: {
            status: ExpenseStatus.VOIDED,
            metadata: mergeMetadata(previous.metadata, {
              voidedBy: actorId,
              voidedAt: new Date().toISOString(),
              voidReason: 'REPLACED'
            })
          }
        });

        const replacement = await this.createExpenseRecordTx(tx, actorId, groupId, previous.currency, dto, {
          replacesExpenseId: expenseId
        });
        await tx.group.update({
          where: { id: groupId },
          data: { balanceVersion: { increment: 1 } }
        });

        return serializeExpense(replacement);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }

  async void(actorId: string, groupId: string, expenseId: string) {
    const expense = await this.prisma.$transaction(
      async (tx) => {
        await lockGroupForFinancialMutation(tx, groupId);
        await this.access.assertActiveMemberTx(tx, groupId, actorId);
        const existing = await tx.expense.findFirst({
          where: { id: expenseId, groupId, status: ExpenseStatus.ACTIVE },
          select: { id: true, metadata: true }
        });

        if (!existing) {
          throw new NotFoundException('Expense not found.');
        }

        const updated = await tx.expense.update({
          where: { id: expenseId },
          data: {
            status: ExpenseStatus.VOIDED,
            metadata: mergeMetadata(existing.metadata, {
              voidedBy: actorId,
              voidedAt: new Date().toISOString(),
              voidReason: 'DELETED'
            })
          },
          include: expenseInclude
        });

        await tx.group.update({
          where: { id: groupId },
          data: { balanceVersion: { increment: 1 } }
        });

        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return serializeExpense(expense);
  }

  private async createExpenseRecordTx(
    tx: Prisma.TransactionClient,
    actorId: string,
    groupId: string,
    currency: string,
    dto: CreateExpenseDto,
    metadata?: Prisma.InputJsonObject
  ): Promise<ExpenseWithRelations> {
    const amountMinor = parseAmount(dto.amount);
    const activeMembers = await tx.groupMember.findMany({
      where: {
        groupId,
        status: 'ACTIVE',
        removedAt: null,
        userId: { not: null }
      },
      select: { userId: true }
    });
    const activeUserIds = activeMembers.map((member) => member.userId).filter((userId): userId is string => Boolean(userId));

    const participants = dto.participants?.length ? dto.participants : activeUserIds;
    const calculatedSplits = calculateSplits(dto, amountMinor, participants);
    await this.access.assertUsersAreActiveMembersTx(tx, groupId, [
      dto.payerId,
      ...calculatedSplits.map((split) => split.userId)
    ]);

    return tx.expense.create({
      data: {
        groupId,
        payerId: dto.payerId,
        createdById: actorId,
        title: dto.title.trim(),
        description: dto.description?.trim(),
        amount: minorToDecimal(amountMinor),
        currency,
        splitType: dto.splitType,
        occurredAt: dto.occurredAt ? new Date(dto.occurredAt) : new Date(),
        metadata,
        splits: {
          create: calculatedSplits.map((split) => ({
            userId: split.userId,
            amount: minorToDecimal(split.amountMinor),
            percentageBasisPoints: split.percentageBasisPoints ? Number(split.percentageBasisPoints) : undefined
          }))
        }
      },
      include: expenseInclude
    });
  }
}

const expenseInclude = {
  payer: true,
  createdBy: true,
  splits: {
    include: { user: true },
    orderBy: { userId: 'asc' }
  }
} satisfies Prisma.ExpenseInclude;

type ExpenseWithRelations = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;

function parseAmount(amount: string): bigint {
  try {
    const amountMinor = parseMoneyToMinor(amount);
    if (amountMinor <= 0n) {
      throw new BadRequestException('Expense amount must be greater than zero.');
    }
    return amountMinor;
  } catch (error) {
    if (error instanceof MoneyError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

function calculateSplits(dto: CreateExpenseDto, amountMinor: bigint, participants: string[]): CalculatedSplit[] {
  try {
    return buildExpenseSplits({
      amountMinor,
      splitType: dto.splitType,
      participants,
      splits: dto.splits
    });
  } catch (error) {
    if (error instanceof SplitValidationError || error instanceof MoneyError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

function mergeMetadata(existing: Prisma.JsonValue, additions: Prisma.InputJsonObject): Prisma.InputJsonObject {
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
    return { ...(existing as Prisma.JsonObject), ...additions };
  }
  return additions;
}

function serializeExpense(expense: ExpenseWithRelations) {
  return {
    id: expense.id,
    groupId: expense.groupId,
    title: expense.title,
    description: expense.description,
    amount: formatMinorToMoney(decimalToMinor(expense.amount)),
    currency: expense.currency,
    splitType: expense.splitType,
    status: expense.status,
    occurredAt: expense.occurredAt,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
    payer: {
      id: expense.payer.id,
      email: expense.payer.email,
      name: expense.payer.name
    },
    createdBy: {
      id: expense.createdBy.id,
      email: expense.createdBy.email,
      name: expense.createdBy.name
    },
    splits: expense.splits.map((split) => ({
      userId: split.userId,
      amount: formatMinorToMoney(decimalToMinor(split.amount)),
      percentageBasisPoints: split.percentageBasisPoints,
      user: {
        id: split.user.id,
        email: split.user.email,
        name: split.user.name
      }
    }))
  };
}
