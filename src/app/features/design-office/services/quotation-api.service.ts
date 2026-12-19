import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  CreateQuotationCommand,
  GetAllQuotationsQuery,
  QuotationDto,
  QuotationsClient,
  UpdateQuotationCommand,
} from '../../../../nswag/api-client';
import { PagedResult, unwrap, unwrapPaged } from '../../../shared/utils/api-response.util';

/** Quotations (/api/Quotations). The list is a POST with the filters in the body. */
@Injectable({ providedIn: 'root' })
export class QuotationApiService {
  private readonly client = inject(QuotationsClient);

  list(query: GetAllQuotationsQuery): Observable<PagedResult<QuotationDto>> {
    return this.client.getAll(query).pipe(unwrapPaged());
  }

  get(id: number): Observable<QuotationDto> {
    return this.client.getById(id).pipe(unwrap());
  }

  /** Create and update take the same body; the command's id decides which one is sent. */
  save(command: CreateQuotationCommand): Observable<boolean> {
    return command.id
      ? this.client.update(command.id, UpdateQuotationCommand.fromJS(command.toJSON())).pipe(unwrap())
      : this.client.create(command).pipe(unwrap());
  }

  delete(id: number): Observable<boolean> {
    return this.client.delete(id).pipe(unwrap());
  }
}
