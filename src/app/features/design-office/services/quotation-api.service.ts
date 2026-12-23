import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  CreateQuotationCommand,
  FileResponse,
  GetAllQuotationsQuery,
  GetProjectDto,
  QuotationDto,
  QuotationStatus,
  QuotationsClient,
  RequestParameter,
  UpdateQuotationCommand,
  UpdateQuotationStatusCommand,
} from '../../../../nswag/api-client';
import { PagedResult, unwrap, unwrapPaged } from '../../../shared/utils/api-response.util';

/** Revisions are separate quotations; each one points at the first through `originalQuotationId`. */
const MAX_REVISIONS = 100;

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
      : this.client.create(command).pipe(unwrap(), map(() => true));
  }

  delete(id: number): Observable<boolean> {
    return this.client.delete(id).pipe(unwrap());
  }

  /** The backend refuses transitions it does not allow with `succeeded: false` and a message. */
  updateStatus(id: number, status: QuotationStatus, note?: { clientResponseNote?: string; revisionNotes?: string }): Observable<QuotationDto> {
    return this.client.updateStatus(id, new UpdateQuotationStatusCommand({ id, status, ...note })).pipe(unwrap());
  }

  /** Returns the new revision, a quotation of its own. */
  createRevision(id: number): Observable<QuotationDto> {
    return this.client.createRevision(id).pipe(unwrap());
  }

  /** Any quotation of the chain can print any of its revisions by number. */
  pdf(id: number, revision?: number): Observable<FileResponse> {
    return this.client.getPdf(id, revision);
  }

  convertToProject(id: number): Observable<GetProjectDto> {
    return this.client.convertToProject(id).pipe(unwrap());
  }

  /**
   * Every revision of the quotation's chain, oldest first. There is no endpoint for this, so the list
   * is searched by the first revision's reference and narrowed to the chain.
   */
  revisions(quotation: QuotationDto): Observable<QuotationDto[]> {
    const rootId = quotation.originalQuotationId ?? quotation.id;
    const rootReference = (quotation.referenceNumber ?? '').replace(/-R\d+$/i, '');
    const query = new GetAllQuotationsQuery({
      requestParameter: new RequestParameter({ pageNumber: 1, pageSize: MAX_REVISIONS, filter: rootReference || undefined }),
    });
    return this.list(query).pipe(map(({ items }) => items
      .filter((item) => item.id === rootId || item.originalQuotationId === rootId)
      .sort((a, b) => (a.revisionNumber ?? 0) - (b.revisionNumber ?? 0))));
  }
}
