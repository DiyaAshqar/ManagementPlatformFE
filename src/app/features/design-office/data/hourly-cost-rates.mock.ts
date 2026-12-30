import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { Observable, defer, delay, of, throwError, timer, switchMap } from 'rxjs';

import { AuthService } from '../../../core/auth/services/auth.service';
import { ApiEnvelope } from '../../../shared/utils/api-response.util';
import type { CreateHourlyCostRateCommand, HourlyCostRateDto } from '../services/cost-rate-api.service';

const DAY = 86_400_000;
const LATENCY = 300;

type StoredRate = Omit<HourlyCostRateDto, 'effectiveTo' | 'isCurrent'>;

/** Adds what the backend computes: when each rate ends, and which one applies on `today`. */
export function withPeriods(rates: readonly StoredRate[], today: Date): HourlyCostRateDto[] {
  const newestFirst = [...rates].sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
  const current = newestFirst.find((rate) => rate.effectiveFrom.getTime() <= today.getTime());
  return newestFirst.map((rate, index) => ({
    ...rate,
    effectiveTo: index ? new Date(newestFirst[index - 1].effectiveFrom.getTime() - DAY) : undefined,
    isCurrent: rate === current,
  }));
}

/** Today as the backend's DateOnly: UTC midnight of the local day. */
export function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

/** Stands in for the generated client until BE-35 (ICON-53) is ready. Entries live until the page is reloaded. */
@Injectable({ providedIn: 'root' })
export class HourlyCostRatesMockClient {
  private readonly auth = inject(AuthService);
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);

  private rates: StoredRate[] = [
    { id: 1, rate: 5, effectiveFrom: new Date('2026-01-01'), createdDate: new Date('2025-12-28T08:30:00Z'), createdByName: 'محاسب المكتب', note: 'كلفة سنة 2026' },
    { id: 2, rate: 5.5, effectiveFrom: new Date('2026-07-01'), createdDate: new Date('2026-06-25T10:15:00Z'), createdByName: 'محاسب المكتب', note: 'بعد تعديل الرواتب' },
  ];

  getAll(): Observable<ApiEnvelope<HourlyCostRateDto[]>> {
    return defer(() => of({ succeeded: true, data: withPeriods(this.rates, todayUtc()) })).pipe(delay(LATENCY));
  }

  create(command: CreateHourlyCostRateCommand): Observable<ApiEnvelope<HourlyCostRateDto>> {
    return timer(LATENCY).pipe(switchMap(() => {
      if (this.rates.some((rate) => rate.effectiveFrom.getTime() === command.effectiveFrom.getTime())) {
        // Same shape as the generated client's exception for a 400.
        const errors = { EffectiveFrom: [this.translate.instant('office.costRates.errors.duplicate')] };
        return throwError(() => ({ status: 400, response: JSON.stringify({ errors }) }));
      }
      const id = Math.max(0, ...this.rates.map((rate) => rate.id)) + 1;
      this.rates = [...this.rates, { ...command, id, createdDate: new Date(), createdByName: this.auth.currentUser()?.fullName }];
      // For real requests the success interceptor shows this.
      this.messages.add({ severity: 'success', summary: this.translate.instant('office.costRates.saved'), life: 4000 });
      return of({ succeeded: true, data: withPeriods(this.rates, todayUtc()).find((rate) => rate.id === id)! });
    }));
  }
}
