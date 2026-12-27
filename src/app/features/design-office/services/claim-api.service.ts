import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  AddClaimAdjustmentCommand,
  ClaimAdjustmentDto,
  ClaimDetailsDto,
  ClaimDto,
  ClaimStatus,
  ClaimSummaryDto,
  ClaimsClient,
  CreateClaimCommand,
  FileResponse,
  UpdateClaimAdjustmentCommand,
  UpdateClaimDueDateCommand,
} from '../../../../nswag/api-client';
import { PagedResult, toPagedResult, unwrap } from '../../../shared/utils/api-response.util';

export interface ClaimListQuery {
  page: number;
  size: number;
  status?: ClaimStatus;
  projectId?: number;
  /** Local calendar days: the client sends them as yyyy-mm-dd. */
  dueFrom?: Date;
  dueTo?: Date;
}

/** A local calendar day as yyyy-mm-dd. */
export function formatDay(day: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
}

/**
 * DueFrom / DueTo are date-only on the API, which answers 400 to a full timestamp, but the generated
 * client writes query dates with toISOString(). This copy writes the plain day instead.
 */
export function dayParam(day: Date | undefined): Date | undefined {
  if (!day) return undefined;
  const copy = new Date(day.getTime());
  copy.toISOString = () => formatDay(day);
  return copy;
}

/** One request gives the page and the summary cards. */
export interface ClaimListResult {
  page: PagedResult<ClaimDto>;
  summary: ClaimSummaryDto;
}

/** Payment claims (/api/Claims). */
@Injectable({ providedIn: 'root' })
export class ClaimApiService {
  private readonly client = inject(ClaimsClient);

  list(query: ClaimListQuery): Observable<ClaimListResult> {
    const { page, size, status, projectId, dueFrom, dueTo } = query;
    return this.client.getAll(page, size, status, projectId, dayParam(dueFrom), dayParam(dueTo)).pipe(
      unwrap(),
      map((data) => ({ page: toPagedResult(data), summary: data.summary ?? new ClaimSummaryDto() })),
    );
  }

  get(id: number): Observable<ClaimDetailsDto> {
    return this.client.getById(id).pipe(unwrap());
  }

  create(command: CreateClaimCommand): Observable<ClaimDto> {
    return this.client.create(command).pipe(unwrap());
  }

  addAdjustment(claimId: number, command: AddClaimAdjustmentCommand): Observable<ClaimAdjustmentDto> {
    return this.client.addAdjustment(claimId, command).pipe(unwrap());
  }

  updateAdjustment(claimId: number, adjustmentId: number, command: UpdateClaimAdjustmentCommand): Observable<ClaimAdjustmentDto> {
    return this.client.updateAdjustment(claimId, adjustmentId, command).pipe(unwrap());
  }

  deleteAdjustment(claimId: number, adjustmentId: number): Observable<ClaimAdjustmentDto> {
    return this.client.deleteAdjustment(claimId, adjustmentId).pipe(unwrap());
  }

  /** The day is required: the generated client cannot send an empty due date. */
  updateDueDate(claimId: number, dueDate: Date): Observable<ClaimDto> {
    return this.client.updateDueDate(claimId, new UpdateClaimDueDateCommand({ dueDate })).pipe(unwrap());
  }

  /** Marks the claim as sent to the client. */
  send(claimId: number): Observable<ClaimDto> {
    return this.client.send(claimId).pipe(unwrap());
  }

  /** The backend refuses this once the claim has a payment. */
  cancel(claimId: number): Observable<ClaimDto> {
    return this.client.cancel(claimId).pipe(unwrap());
  }

  pdf(claimId: number): Observable<FileResponse> {
    return this.client.getPdf(claimId);
  }
}
