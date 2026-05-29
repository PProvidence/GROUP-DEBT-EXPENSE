import { formatMinorToMoney, parseMoneyToMinor } from './money';

describe('money', () => {
  it('parses and formats money without floating point arithmetic', () => {
    expect(parseMoneyToMinor('12000.50')).toBe(1_200_050n);
    expect(formatMinorToMoney(1_200_050n)).toBe('12000.50');
  });

  it('rejects values that exceed the supported decimal scale', () => {
    expect(() => parseMoneyToMinor('10.001')).toThrow('more than 2 decimal places');
  });
});
