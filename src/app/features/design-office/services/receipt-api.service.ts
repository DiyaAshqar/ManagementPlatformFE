import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { CreateReceiptCommand, ReceiptClient, ReceiptDto } from '../../../../nswag/api-client';
import { unwrap } from '../../../shared/utils/api-response.util';

export interface ReceiptListQuery {
  projectId?: number | null;
  clientId?: number | null;
}

/** Client receipts (/api/Receipt). */
@Injectable({ providedIn: 'root' })
export class ReceiptApiService {
  private readonly client = inject(ReceiptClient);

  /** Without a project or a client the API lists every receipt. Newest first. */
  list(query: ReceiptListQuery = {}): Observable<ReceiptDto[]> {
    return this.client.getAll(query.projectId ?? undefined, query.clientId ?? undefined).pipe(
      unwrap(),
      map((items) => [...(items ?? [])].sort((a, b) =>
        (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0) || (b.id ?? 0) - (a.id ?? 0))),
    );
  }

  create(command: CreateReceiptCommand): Observable<ReceiptDto> {
    return this.client.save(command).pipe(unwrap());
  }

  delete(id: number): Observable<void> {
    return this.client.delete(id).pipe(unwrap(), map(() => undefined));
  }
}
