import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { MoneyError, formatMinorToMoney, parseMoneyToMinor } from '@group-expense/domain';
import { GroupRole, Prisma, SettlementStatus } from '@prisma/client';
import { LedgerService } from '../balances/ledger.service';
import { PaginationDto } from '../common/pagination.dto';
import { decimalToMinor, minorToDecimal } from '../common/prisma-money';
import { GroupAccessService } from '../groups/group-access.service';
import { lockGroupForFinancialMutation } from '../prisma/group-lock';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSettlementDto } from './dto/create-settlement.dto';

@Injectable()
export class SettlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GroupAccessService,
    private readonly ledger: LedgerService
  ) {}

  async list(actorId: string, groupId: string, pagination: PaginationDto) {
    await this.access.assertActiveMember(groupId, actorId);
    const skip = (pagination.page - 1) * pagination.pageSize;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.settlement.findMany({
        where: { groupId, status: SettlementStatus.COMPLETED },
        include: settlementInclude,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pagination.pageSize
      }),
      this.prisma.settlement.count({ where: { groupId, status: SettlementStatus.COMPLETED } })
    ]);

    return {
      items: items.map(serializeSettlement),
      page: pagination.page,
      pageSize: pagination.pageSize,
      total
    };
  }

  async create(actorId: string, groupId: string, dto: CreateSettlementDto) {
    return this.prisma.$transaction(
      async (tx) => {
        await lockGroupForFinancialMutation(tx, groupId);
        const actorMembership = await this.access.assertActiveMemberTx(tx, groupId, actorId);

        if (dto.payerId === dto.receiverId) {
          throw new BadRequestException('Settlement payer and receiver must be different users.');
        }

        await this.access.assertUsersAreActiveMembersTx(tx, groupId, [dto.payerId, dto.receiverId]);
        if (
          actorId !== dto.payerId &&
          actorMembership.role !== GroupRole.OWNER &&
          actorMembership.role !== GroupRole.ADMIN
        ) {
          throw new ForbiddenException('Only the payer or a group admin can record this settlement.');
        }

        const amountMinor = parseSettlementAmount(dto.amount);
        const ledger = await this.ledger.loadGroupLedger(groupId, tx);
        const balances = new Map(ledger.balances.map((balance) => [balance.userId, balance.amountMinor]));
        const payerBalance = balances.get(dto.payerId) ?? 0n;
        const receiverBalance = balances.get(dto.receiverId) ?? 0n;

        if (payerBalance >= 0n || receiverBalance <= 0n) {
          throw new BadRequestException('Settlement must be from a debtor to a creditor.');
        }

        const maxAllowed = -payerBalance < receiverBalance ? -payerBalance : receiverBalance;
        if (amountMinor > maxAllowed) {
          throw new BadRequestException(`Settlement would overpay the current debt. Max allowed is ${formatMinorToMoney(maxAllowed)}.`);
        }

        const settlement = await tx.settlement.create({
          data: {
            groupId,
            payerId: dto.payerId,
            receiverId: dto.receiverId,
            createdById: actorId,
            amount: minorToDecimal(amountMinor),
            currency: ledger.group.currency,
            note: dto.note?.trim()
          },
          include: settlementInclude
        });

        await tx.group.update({
          where: { id: groupId },
          data: { balanceVersion: { increment: 1 } }
        });

        return {
          ...serializeSettlement(settlement),
          isFullSettlement: amountMinor === maxAllowed
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }
}

const settlementInclude = {
  payer: true,
  receiver: true,
  createdBy: true
} satisfies Prisma.SettlementInclude;

type SettlementWithRelations = Prisma.SettlementGetPayload<{ include: typeof settlementInclude }>;

function parseSettlementAmount(amount: string): bigint {
  try {
    const amountMinor = parseMoneyToMinor(amount);
    if (amountMinor <= 0n) {
      throw new BadRequestException('Settlement amount must be greater than zero.');
    }
    return amountMinor;
  } catch (error) {
    if (error instanceof MoneyError) {
      throw new BadRequestException(error.message);
    }
    throw error;
  }
}

function serializeSettlement(settlement: SettlementWithRelations) {
  return {
    id: settlement.id,
    groupId: settlement.groupId,
    amount: formatMinorToMoney(decimalToMinor(settlement.amount)),
    currency: settlement.currency,
    status: settlement.status,
    note: settlement.note,
    createdAt: settlement.createdAt,
    payer: {
      id: settlement.payer.id,
      email: settlement.payer.email,
      name: settlement.payer.name
    },
    receiver: {
      id: settlement.receiver.id,
      email: settlement.receiver.email,
      name: settlement.receiver.name
    },
    createdBy: {
      id: settlement.createdBy.id,
      email: settlement.createdBy.email,
      name: settlement.createdBy.name
    }
  };
}
