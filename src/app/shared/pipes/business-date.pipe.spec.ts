import { formatBusinessDate } from './business-date.pipe';

describe('formatBusinessDate', () => {
  it('keeps the calendar day for API dates and for dates picked locally', () => {
    expect(formatBusinessDate(new Date('2026-12-15'), 'date', 'en')).toBe('15 Dec 2026');
    expect(formatBusinessDate('2026-12-15', 'date', 'en')).toBe('15 Dec 2026');
    expect(formatBusinessDate(new Date(2026, 11, 15), 'date', 'en')).toBe('15 Dec 2026');
  });

  it('adds the local time for moments and uses Latin digits in Arabic', () => {
    expect(formatBusinessDate(new Date(2026, 11, 15, 14, 30), 'dateTime', 'en')).toContain('14:30');
    expect(formatBusinessDate('2026-12-15', 'date', 'ar')).toMatch(/15.*2026/);
  });

  it('shows a dash for missing or invalid values', () => {
    expect(formatBusinessDate(null, 'date', 'en')).toBe('—');
    expect(formatBusinessDate('nonsense', 'dateTime', 'en')).toBe('—');
    expect(formatBusinessDate(new Date('0001-01-01T00:00:00'), 'date', 'en')).toBe('—');
  });
});
