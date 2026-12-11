import { moneyAtLeastPercent, sumMoney } from './exact-money';

describe('persisted two-decimal money', () => {
  it('preserves decimal strings, negative amounts and cancellation of large balances', () => {
    expect(sumMoney(['0.10', '0.20', '-0.05'])).toBe(0.25);
    expect(sumMoney(['9999999999999.99', '-9999999999999.98'])).toBe(0.01);
    expect(sumMoney([])).toBe(0);
  });
  it('rejects a total whose last cent would be lost in the numeric response', () => {
    expect(() =>
      sumMoney([...Array(10).fill('9007199254740.99'), '0.01'])
    ).toThrow(RangeError);
  });
  it.each(['0.001', 'NaN', Infinity, '', undefined])(
    'does not silently round or zero an invalid amount: %s',
    (value) => {
      expect(() => sumMoney([value])).toThrow(TypeError);
    }
  );
  it('compares budget thresholds in integer cents', () => {
    expect(moneyAtLeastPercent('0.08', '0.10', 80)).toBe(true);
    expect(moneyAtLeastPercent('0.07', '0.10', 80)).toBe(false);
    expect(moneyAtLeastPercent('-0.01', '0.10', 80)).toBe(false);
    expect(moneyAtLeastPercent('0.10', '0.10', 100)).toBe(true);
    expect(moneyAtLeastPercent('0.10', '0.00', 80)).toBe(false);
  });
});
