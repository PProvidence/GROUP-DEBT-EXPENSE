import { formatMinorToMoney, parseMoneyToMinor } from '@group-expense/domain';
import { Prisma } from '@prisma/client';

export function minorToDecimal(amountMinor: bigint): Prisma.Decimal {
  return new Prisma.Decimal(formatMinorToMoney(amountMinor));
}

export function decimalToMinor(amount: Prisma.Decimal | string): bigint {
  return parseMoneyToMinor(amount.toString());
}
