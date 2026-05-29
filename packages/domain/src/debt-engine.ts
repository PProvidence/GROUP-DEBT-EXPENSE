import { MinorUnit, sumMinor } from './money';

export interface ExpenseSplitLedgerEntry {
  userId: string;
  amountMinor: MinorUnit;
}

export interface ExpenseLedgerEntry {
  id?: string;
  payerId: string;
  amountMinor: MinorUnit;
  splits: readonly ExpenseSplitLedgerEntry[];
}

export interface SettlementLedgerEntry {
  id?: string;
  payerId: string;
  receiverId: string;
  amountMinor: MinorUnit;
}

export interface NetBalance {
  userId: string;
  amountMinor: MinorUnit;
}

export interface SimplifiedSettlement {
  fromUserId: string;
  toUserId: string;
  amountMinor: MinorUnit;
}

export class DebtEngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DebtEngineError';
  }
}

export function computeNetBalances(
  seedUserIds: readonly string[],
  expenses: readonly ExpenseLedgerEntry[],
  settlements: readonly SettlementLedgerEntry[]
): NetBalance[] {
  const balances = new Map<string, MinorUnit>();

  for (const userId of seedUserIds) {
    balances.set(userId, 0n);
  }

  for (const expense of expenses) {
    const splitTotal = sumMinor(expense.splits.map((split) => split.amountMinor));
    if (splitTotal !== expense.amountMinor) {
      throw new DebtEngineError(`Expense ${expense.id ?? '<unknown>'} split total does not equal amount.`);
    }

    addToBalance(balances, expense.payerId, expense.amountMinor);
    for (const split of expense.splits) {
      addToBalance(balances, split.userId, -split.amountMinor);
    }
  }

  for (const settlement of settlements) {
    if (settlement.payerId === settlement.receiverId) {
      throw new DebtEngineError(`Settlement ${settlement.id ?? '<unknown>'} payer and receiver must differ.`);
    }
    if (settlement.amountMinor <= 0n) {
      throw new DebtEngineError(`Settlement ${settlement.id ?? '<unknown>'} amount must be positive.`);
    }

    // A settlement is cash paid by a debtor to a creditor. That reduces the
    // debtor's liability and reduces the creditor's receivable.
    addToBalance(balances, settlement.payerId, settlement.amountMinor);
    addToBalance(balances, settlement.receiverId, -settlement.amountMinor);
  }

  const total = sumMinor([...balances.values()]);
  if (total !== 0n) {
    throw new DebtEngineError(`Ledger is not zero-sum. Difference in minor units: ${total.toString()}`);
  }

  return [...balances.entries()]
    .map(([userId, amountMinor]) => ({ userId, amountMinor }))
    .sort((a, b) => a.userId.localeCompare(b.userId));
}

export function simplifyDebts(balances: readonly NetBalance[]): SimplifiedSettlement[] {
  const creditors = balances
    .filter((balance) => balance.amountMinor > 0n)
    .map((balance) => ({ userId: balance.userId, amountMinor: balance.amountMinor }))
    .sort(compareByAmountDescThenUserId);

  const debtors = balances
    .filter((balance) => balance.amountMinor < 0n)
    .map((balance) => ({ userId: balance.userId, amountMinor: -balance.amountMinor }))
    .sort(compareByAmountDescThenUserId);

  const settlements: SimplifiedSettlement[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = debtor.amountMinor < creditor.amountMinor ? debtor.amountMinor : creditor.amountMinor;

    if (amount > 0n) {
      settlements.push({
        fromUserId: debtor.userId,
        toUserId: creditor.userId,
        amountMinor: amount
      });
    }

    debtor.amountMinor -= amount;
    creditor.amountMinor -= amount;

    if (debtor.amountMinor === 0n) {
      debtorIndex += 1;
    }
    if (creditor.amountMinor === 0n) {
      creditorIndex += 1;
    }
  }

  return settlements;
}

function addToBalance(balances: Map<string, MinorUnit>, userId: string, amountMinor: MinorUnit): void {
  balances.set(userId, (balances.get(userId) ?? 0n) + amountMinor);
}

function compareByAmountDescThenUserId(
  a: { userId: string; amountMinor: MinorUnit },
  b: { userId: string; amountMinor: MinorUnit }
): number {
  if (a.amountMinor === b.amountMinor) {
    return a.userId.localeCompare(b.userId);
  }
  return a.amountMinor > b.amountMinor ? -1 : 1;
}
