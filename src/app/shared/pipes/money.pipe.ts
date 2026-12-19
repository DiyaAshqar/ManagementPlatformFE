import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

import { formatAppNumber } from './app-number.pipe';

/** `11300 | money` → "11,300.000 JOD" / "11,300.000 د.أ". Pass a label for another currency. */
@Pipe({ name: 'money', standalone: true, pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly translate = inject(TranslateService);

  transform(value: number | null | undefined, currency?: string | null): string {
    const amount = formatAppNumber(value);
    return amount === null ? '—' : `${amount} ${currency || this.translate.instant('business.currency')}`;
  }
}
