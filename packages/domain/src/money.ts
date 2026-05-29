export const DEFAULT_MONEY_SCALE = 2;

export type MinorUnit = bigint;

export class MoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MoneyError';
  }
}

function pow10(scale: number): bigint {
  if (!Number.isInteger(scale) || scale < 0 || scale > 6) {
    throw new MoneyError('Money scale must be an integer between 0 and 6.');
  }
  return 10n ** BigInt(scale);
}

export function parseMoneyToMinor(value: string, scale = DEFAULT_MONEY_SCALE): MinorUnit {
  const text = value.trim();
  if (!/^-?\d+(\.\d+)?$/.test(text)) {
    throw new MoneyError(`Invalid decimal money value: ${value}`);
  }

  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;
  const [wholePart, fractionPart = ''] = unsigned.split('.');

  if (fractionPart.length > scale) {
    throw new MoneyError(`Money value has more than ${scale} decimal places: ${value}`);
  }

  const factor = pow10(scale);
  const whole = BigInt(wholePart) * factor;
  const fractionText = fractionPart.padEnd(scale, '0') || '0';
  const fraction = BigInt(fractionText);
  const amount = whole + fraction;

  return negative ? -amount : amount;
}

export function formatMinorToMoney(amount: MinorUnit, scale = DEFAULT_MONEY_SCALE): string {
  const factor = pow10(scale);
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const whole = absolute / factor;
  const fraction = (absolute % factor).toString().padStart(scale, '0');
  const sign = negative ? '-' : '';

  return scale === 0 ? `${sign}${whole.toString()}` : `${sign}${whole.toString()}.${fraction}`;
}

export function assertPositiveMinor(amount: MinorUnit, label = 'amount'): void {
  if (amount <= 0n) {
    throw new MoneyError(`${label} must be greater than zero.`);
  }
}

export function sumMinor(amounts: readonly MinorUnit[]): MinorUnit {
  return amounts.reduce((total, amount) => total + amount, 0n);
}

export function parsePercentageToBasisPoints(value: string): bigint {
  const basisPoints = parseMoneyToMinor(value, 2);
  if (basisPoints < 0n || basisPoints > 10_000n) {
    throw new MoneyError('Percentage must be between 0 and 100.');
  }
  return basisPoints;
}
