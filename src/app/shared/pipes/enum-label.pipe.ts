import { Pipe, PipeTransform, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';
import { map } from 'rxjs';

import { BUSINESS_ENUMS, BusinessEnumName, BusinessEnumValue, businessEnumLabelKey } from '../models/business-enums';

/** `'partiallyPaid' | enumLabel: 'claimStatus'` → translated label; unknown values are shown as they are. */
@Pipe({ name: 'enumLabel', standalone: true, pure: false })
export class EnumLabelPipe implements PipeTransform {
  private readonly translate = inject(TranslateService);

  transform(value: string | null | undefined, name: BusinessEnumName): string {
    if (!value) return '—';
    const known = (BUSINESS_ENUMS[name] as readonly string[]).includes(value);
    return known ? this.translate.instant(businessEnumLabelKey(name, value)) : value;
  }
}

export interface EnumOption<V extends string = string> {
  label: string;
  value: V;
}

/** Dropdown options for an enum, re-translated when the language changes. Call in an injection context. */
export function injectEnumOptions<N extends BusinessEnumName>(name: N): Signal<EnumOption<BusinessEnumValue<N>>[]> {
  const values: readonly string[] = BUSINESS_ENUMS[name];
  const keys = values.map((value) => businessEnumLabelKey(name, value));
  return toSignal(
    inject(TranslateService).stream(keys).pipe(
      map((labels: Record<string, string>) => values.map((value, index) => ({ value: value as BusinessEnumValue<N>, label: labels[keys[index]] }))),
    ),
    { initialValue: [] },
  );
}
