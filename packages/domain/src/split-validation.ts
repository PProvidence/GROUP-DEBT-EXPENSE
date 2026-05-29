import {
  MinorUnit,
  assertPositiveMinor,
  parseMoneyToMinor,
  parsePercentageToBasisPoints,
  sumMinor
} from './money';

export type SplitType = 'EQUAL' | 'CUSTOM' | 'PERCENTAGE';

export interface RequestedSplit {
  userId: string;
  amount?: string;
  percentage?: string;
}

export interface BuildSplitsInput {
  amountMinor: MinorUnit;
  splitType: SplitType;
  participants?: readonly string[];
  splits?: readonly RequestedSplit[];
}

export interface CalculatedSplit {
  userId: string;
  amountMinor: MinorUnit;
  percentageBasisPoints?: bigint;
}

export class SplitValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SplitValidationError';
  }
}

export function uniqueUserIds(userIds: readonly string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];

  for (const userId of userIds) {
    if (!userId || userId.trim().length === 0) {
      throw new SplitValidationError('Participant user id is required.');
    }
    if (!seen.has(userId)) {
      seen.add(userId);
      unique.push(userId);
    }
  }

  if (unique.length !== userIds.length) {
    throw new SplitValidationError('Duplicate participants are not allowed.');
  }

  return unique;
}

export function buildExpenseSplits(input: BuildSplitsInput): CalculatedSplit[] {
  assertPositiveMinor(input.amountMinor, 'expense amount');

  if (input.splitType === 'EQUAL') {
    return buildEqualSplits(input.amountMinor, input.participants ?? []);
  }

  if (input.splitType === 'CUSTOM') {
    return buildCustomSplits(input.amountMinor, input.splits ?? []);
  }

  return buildPercentageSplits(input.amountMinor, input.splits ?? []);
}

function buildEqualSplits(amountMinor: MinorUnit, participants: readonly string[]): CalculatedSplit[] {
  const userIds = uniqueUserIds(participants);
  if (userIds.length === 0) {
    throw new SplitValidationError('At least one participant is required.');
  }

  const sorted = [...userIds].sort();
  const count = BigInt(sorted.length);
  const base = amountMinor / count;
  let remainder = amountMinor % count;

  return sorted.map((userId) => {
    const extra = remainder > 0n ? 1n : 0n;
    remainder -= extra;
    return { userId, amountMinor: base + extra };
  });
}

function buildCustomSplits(amountMinor: MinorUnit, splits: readonly RequestedSplit[]): CalculatedSplit[] {
  if (splits.length === 0) {
    throw new SplitValidationError('Custom split rows are required.');
  }

  uniqueUserIds(splits.map((split) => split.userId));

  const calculated = splits.map((split) => {
    if (!split.amount) {
      throw new SplitValidationError('Custom split amount is required.');
    }
    const splitAmount = parseMoneyToMinor(split.amount);
    assertPositiveMinor(splitAmount, 'split amount');
    return { userId: split.userId, amountMinor: splitAmount };
  });

  if (sumMinor(calculated.map((split) => split.amountMinor)) !== amountMinor) {
    throw new SplitValidationError('Custom split amounts must equal the expense amount.');
  }

  return calculated;
}

function buildPercentageSplits(amountMinor: MinorUnit, splits: readonly RequestedSplit[]): CalculatedSplit[] {
  if (splits.length === 0) {
    throw new SplitValidationError('Percentage split rows are required.');
  }

  uniqueUserIds(splits.map((split) => split.userId));

  const percentages = splits.map((split) => {
    if (!split.percentage) {
      throw new SplitValidationError('Percentage value is required.');
    }
    const basisPoints = parsePercentageToBasisPoints(split.percentage);
    if (basisPoints <= 0n) {
      throw new SplitValidationError('Percentage value must be greater than zero.');
    }
    return { userId: split.userId, basisPoints };
  });

  if (sumMinor(percentages.map((split) => split.basisPoints)) !== 10_000n) {
    throw new SplitValidationError('Percentage splits must sum to 100.00.');
  }

  const rawAllocations = percentages.map((split) => {
    const numerator = amountMinor * split.basisPoints;
    return {
      userId: split.userId,
      percentageBasisPoints: split.basisPoints,
      amountMinor: numerator / 10_000n,
      remainder: numerator % 10_000n
    };
  });

  let residual = amountMinor - sumMinor(rawAllocations.map((split) => split.amountMinor));
  const residualOrder = [...rawAllocations].sort((a, b) => {
    if (a.remainder === b.remainder) {
      return a.userId.localeCompare(b.userId);
    }
    return a.remainder > b.remainder ? -1 : 1;
  });

  for (const split of residualOrder) {
    if (residual <= 0n) {
      break;
    }
    split.amountMinor += 1n;
    residual -= 1n;
  }

  return rawAllocations.map(({ userId, amountMinor: allocatedMinor, percentageBasisPoints }) => ({
    userId,
    amountMinor: allocatedMinor,
    percentageBasisPoints
  }));
}
