import { Pipe, PipeTransform, inject } from '@angular/core';

import { LanguageService } from '../../core/services/language.service';

export type BusinessDateKind = 'date' | 'dateTime';

const DATE_FORMAT: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: '2-digit' };
const TIME_FORMAT: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
/** Earlier dates are placeholders, not real dates. */
const NO_DATE_BEFORE = Date.UTC(1900, 0, 1);

/**
 * 'date' is for DateOnly fields: a calendar day that must not shift with the time zone.
 * The API client parses them as UTC midnight, so those are read back in UTC; dates
 * picked in a calendar are local and are read as local.
 * 'dateTime' is for moments in time, shown in the user's time zone.
 */
export function formatBusinessDate(value: Date | string | null | undefined, kind: BusinessDateKind, language: string): string {
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  // .NET sends DateTime.MinValue (0001-01-01) for a date that was never set.
  if (Number.isNaN(date.getTime()) || date.getTime() < NO_DATE_BEFORE) return '—';

  const locale = language === 'ar' ? 'ar-u-nu-latn' : 'en-GB';
  if (kind === 'dateTime') return new Intl.DateTimeFormat(locale, { ...DATE_FORMAT, ...TIME_FORMAT }).format(date);

  const isUtcMidnight = date.getTime() % 86_400_000 === 0;
  return new Intl.DateTimeFormat(locale, { ...DATE_FORMAT, timeZone: isUtcMidnight ? 'UTC' : undefined }).format(date);
}

/** `claim.dueDate | businessDate` or `event.createdAt | businessDate: 'dateTime'`. */
@Pipe({ name: 'businessDate', standalone: true, pure: false })
export class BusinessDatePipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(value: Date | string | null | undefined, kind: BusinessDateKind = 'date'): string {
    return formatBusinessDate(value, kind, this.language.currentLanguage());
  }
}
