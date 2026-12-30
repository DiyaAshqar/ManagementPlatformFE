import { withPeriods } from './hourly-cost-rates.mock';

const rate = (id: number, from: string) => ({ id, rate: id, effectiveFrom: new Date(from), createdDate: new Date(from) });

describe('withPeriods', () => {
  it('ends each rate the day before the next one, newest first', () => {
    const result = withPeriods([rate(1, '2026-01-01'), rate(2, '2026-07-01')], new Date('2026-12-26'));
    expect(result.map((item) => item.id)).toEqual([2, 1]);
    expect(result[0].effectiveTo).toBeUndefined();
    expect(result[1].effectiveTo).toEqual(new Date('2026-06-30'));
    expect(result.map((item) => item.isCurrent)).toEqual([true, false]);
  });

  it('keeps the running rate current when a later one is entered in advance', () => {
    const result = withPeriods([rate(1, '2026-01-01'), rate(2, '2027-01-01')], new Date('2026-12-26'));
    expect(result.map((item) => item.isCurrent)).toEqual([false, true]);
  });
});
