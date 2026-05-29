import { buildExpenseSplits } from './split-validation';

describe('split validation', () => {
  it('allocates equal split rounding residuals deterministically', () => {
    const splits = buildExpenseSplits({
      amountMinor: 10_001n,
      splitType: 'EQUAL',
      participants: ['user-c', 'user-a', 'user-b']
    });

    expect(splits).toEqual([
      { userId: 'user-a', amountMinor: 3334n },
      { userId: 'user-b', amountMinor: 3334n },
      { userId: 'user-c', amountMinor: 3333n }
    ]);
  });

  it('requires custom splits to equal the expense total', () => {
    expect(() =>
      buildExpenseSplits({
        amountMinor: 12_000n,
        splitType: 'CUSTOM',
        splits: [
          { userId: 'a', amount: '60.00' },
          { userId: 'b', amount: '50.00' }
        ]
      })
    ).toThrow('must equal');
  });

  it('allocates percentage split rounding residuals by largest remainder', () => {
    const splits = buildExpenseSplits({
      amountMinor: 10_000n,
      splitType: 'PERCENTAGE',
      splits: [
        { userId: 'a', percentage: '33.33' },
        { userId: 'b', percentage: '33.33' },
        { userId: 'c', percentage: '33.34' }
      ]
    });

    expect(splits.reduce((total, split) => total + split.amountMinor, 0n)).toBe(10_000n);
    expect(splits.find((split) => split.userId === 'c')?.amountMinor).toBe(3334n);
  });
});
