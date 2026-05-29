import { computeNetBalances, simplifyDebts } from './debt-engine';

describe('debt engine', () => {
  it('computes zero-sum balances for expenses and partial settlements', () => {
    const balances = computeNetBalances(
      ['a', 'b', 'c'],
      [
        {
          payerId: 'a',
          amountMinor: 12_000n,
          splits: [
            { userId: 'a', amountMinor: 4_000n },
            { userId: 'b', amountMinor: 4_000n },
            { userId: 'c', amountMinor: 4_000n }
          ]
        }
      ],
      [{ payerId: 'b', receiverId: 'a', amountMinor: 2_000n }]
    );

    expect(balances).toEqual([
      { userId: 'a', amountMinor: 6_000n },
      { userId: 'b', amountMinor: -2_000n },
      { userId: 'c', amountMinor: -4_000n }
    ]);
    expect(balances.reduce((total, balance) => total + balance.amountMinor, 0n)).toBe(0n);
  });

  it('simplifies transitive debts into debtor to creditor payments', () => {
    const simplified = simplifyDebts([
      { userId: 'a', amountMinor: -1_000n },
      { userId: 'b', amountMinor: 0n },
      { userId: 'c', amountMinor: 1_000n }
    ]);

    expect(simplified).toEqual([{ fromUserId: 'a', toUserId: 'c', amountMinor: 1_000n }]);
  });

  it('uses at most non-zero user count minus one greedy transfers for common ledgers', () => {
    const simplified = simplifyDebts([
      { userId: 'a', amountMinor: -7_000n },
      { userId: 'b', amountMinor: -3_000n },
      { userId: 'c', amountMinor: 4_000n },
      { userId: 'd', amountMinor: 6_000n }
    ]);

    expect(simplified).toEqual([
      { fromUserId: 'a', toUserId: 'd', amountMinor: 6_000n },
      { fromUserId: 'a', toUserId: 'c', amountMinor: 1_000n },
      { fromUserId: 'b', toUserId: 'c', amountMinor: 3_000n }
    ]);
  });
});
