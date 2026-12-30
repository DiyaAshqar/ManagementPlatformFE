import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { unwrap } from '../../../shared/utils/api-response.util';
import { HourlyCostRatesMockClient } from '../data/hourly-cost-rates.mock';

/** One entry of the office-wide hourly labor cost. Days are UTC midnight, like the generated clients return them. */
export interface HourlyCostRateDto {
  id: number;
  rate: number;
  effectiveFrom: Date;
  /** The day before the next rate starts; missing on the newest one. */
  effectiveTo?: Date;
  note?: string;
  createdDate: Date;
  createdByName?: string;
  /** The rate that applies today. */
  isCurrent: boolean;
}

export interface CreateHourlyCostRateCommand {
  rate: number;
  effectiveFrom: Date;
  note?: string;
}

/**
 * Hourly cost rates (/api/hourly-cost-rates).
 *
 * The backend (BE-35 / ICON-53) is not ready: this runs on a mock with the proposed contract. Once the endpoints are in
 * Swagger, inject the generated client here and use its types, then delete the mock.
 */
@Injectable({ providedIn: 'root' })
export class CostRateApiService {
  private readonly client = inject(HourlyCostRatesMockClient);

  /** Newest first. The history is append-only: a correction is a new entry. */
  history(): Observable<HourlyCostRateDto[]> {
    return this.client.getAll().pipe(
      unwrap(),
      map((rates) => [...rates].sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime())),
    );
  }

  create(command: CreateHourlyCostRateCommand): Observable<HourlyCostRateDto> {
    return this.client.create(command).pipe(unwrap());
  }
}
