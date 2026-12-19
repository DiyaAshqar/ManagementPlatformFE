import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { GetAllQuotationsQuery, QuotationDto, QuotationsClient } from '../../../../nswag/api-client';
import { PagedResult, unwrap, unwrapPaged } from '../../../shared/utils/api-response.util';

/** Quotations (/api/Quotations). The list is a POST with the filters in the body. */
@Injectable({ providedIn: 'root' })
export class QuotationApiService {
  private readonly client = inject(QuotationsClient);

  list(query: GetAllQuotationsQuery): Observable<PagedResult<QuotationDto>> {
    return this.client.getAll(query).pipe(unwrapPaged());
  }

  delete(id: number): Observable<boolean> {
    return this.client.delete(id).pipe(unwrap());
  }
}
