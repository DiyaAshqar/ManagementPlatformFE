import { Component, DestroyRef, computed, effect, inject, input, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';

import { ClaimDto, ClaimStatus, ClaimSummaryDto } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { EnumLabelPipe, injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { ClaimApiService, ClaimListQuery } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { CreateClaimDialogComponent } from '../create-claim-dialog/create-claim-dialog.component';

export interface ClaimListFilters {
  status: ClaimStatus | null;
  projectId: number | null;
  dueFrom: Date | null;
  dueTo: Date | null;
  page: number;
  size: number;
}

export const CLAIM_PAGE_SIZES = [10, 20, 50] as const;

/** The four cards, in the order the API sends them. */
export const SUMMARY_CARDS = [
  { key: 'due', labelKey: 'office.claims.statDue', tone: 'amber', icon: 'pi pi-clock' },
  { key: 'sent', labelKey: 'office.claims.statSent', tone: 'blue', icon: 'pi pi-send' },
  { key: 'overdue', labelKey: 'office.claims.statLate', tone: 'red', icon: 'pi pi-exclamation-triangle' },
  { key: 'scheduled', labelKey: 'office.claims.statScheduled', tone: 'slate', icon: 'pi pi-calendar' },
] as const;

/** Remaining = amount - paid, as the list does not send it. Null for a cancelled claim: nothing is owed on it. */
export function remaining(claim: ClaimDto): number | null {
  if (claim.status === ClaimStatus.Cancelled) return null;
  return Math.max(0, (claim.amount ?? 0) - (claim.paidAmount ?? 0));
}

export function claimListQuery(filters: ClaimListFilters, fixedProjectId: number | null): ClaimListQuery {
  return {
    page: filters.page,
    size: filters.size,
    status: filters.status ?? undefined,
    projectId: fixedProjectId ?? filters.projectId ?? undefined,
    dueFrom: filters.dueFrom ?? undefined,
    dueTo: filters.dueTo ?? undefined,
  };
}

/** Claims register with its summary cards (ICON-51): all claims, or one project's claims inside its "Claims" tab. */
@Component({
  selector: 'app-claims-list',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DatePickerModule, SelectModule, SkeletonModule, TableModule,
    LoadErrorComponent, StatusBadgeComponent, CreateClaimDialogComponent, BusinessDatePipe, EnumLabelPipe, MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './claims-list.component.html',
})
export class ClaimsListComponent {
  private readonly api = inject(ClaimApiService);
  private readonly projects = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Set inside a project: the project filter and column are hidden. */
  readonly projectId = input<number | null>(null);

  protected readonly pageSizes = CLAIM_PAGE_SIZES;
  protected readonly cards = SUMMARY_CARDS;
  protected readonly statusOptions = injectEnumOptions('claimStatus');

  private readonly projectList = rxResource({
    params: () => this.projectId(),
    stream: ({ params }) => params ? of(null) : this.projects.list({ page: 1, size: 100 }),
  });
  protected readonly projectOptions = computed(() => (resourceValue(this.projectList)?.items ?? [])
    .filter((project) => project.id)
    .map((project) => ({ value: project.id!, label: project.title || project.projectNumber || `#${project.id}` })));
  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  private readonly clientNames = computed(() =>
    // Same as the claim's clientName on the details page: the representer, else the contact person.
    new Map((resourceValue(this.clients) ?? []).map((client) => [client.id, client.representerName?.trim() || client.contactPerson?.trim() || `#${client.id}`])));

  protected readonly filters = signal<ClaimListFilters>({ status: null, projectId: null, dueFrom: null, dueTo: null, page: 1, size: CLAIM_PAGE_SIZES[0] });
  protected readonly hasFilters = computed(() => {
    const { status, projectId, dueFrom, dueTo } = this.filters();
    return !!(status || projectId || dueFrom || dueTo);
  });

  protected readonly claims = signal<ClaimDto[]>([]);
  protected readonly summary = signal<ClaimSummaryDto | null>(null);
  protected readonly totalRecords = signal(0);
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly creating = signal(false);

  private readonly load$ = new Subject<void>();

  constructor() {
    this.load$.pipe(
      tap(() => this.loading.set(true)),
      // Errors are shown as toasts by the HTTP interceptors.
      switchMap(() => this.api.list(claimListQuery(this.filters(), this.projectId())).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((result) => {
      this.loading.set(false);
      if (!result) {
        this.failed.set(true);
        return;
      }
      this.failed.set(false);
      this.loaded.set(true);
      this.claims.set(result.page.items);
      this.summary.set(result.summary);
      this.totalRecords.set(result.page.totalRecords);
    });

    effect(() => {
      this.projectId();
      untracked(() => this.load$.next());
    });
  }

  protected projectName(claim: ClaimDto): string {
    return this.projectOptions().find((option) => option.value === claim.projectId)?.label ?? `#${claim.projectId}`;
  }

  protected clientName(claim: ClaimDto): string {
    return this.clientNames().get(claim.clientId) ?? (claim.clientId ? `#${claim.clientId}` : '—');
  }

  protected remaining(claim: ClaimDto): number | null {
    return remaining(claim);
  }

  protected setFilter(patch: Partial<ClaimListFilters>): void {
    this.filters.set({ ...this.filters(), ...patch, page: 1 });
    this.load$.next();
  }

  protected clearFilters(): void {
    this.setFilter({ status: null, projectId: null, dueFrom: null, dueTo: null });
  }

  protected changePage(event: TableLazyLoadEvent): void {
    const size = event.rows ?? this.filters().size;
    const page = Math.floor((event.first ?? 0) / size) + 1;
    const current = this.filters();
    if (page === current.page && size === current.size) return;
    this.filters.set({ ...current, page, size });
    this.load$.next();
  }

  protected retry(): void {
    this.load$.next();
  }

  protected onCreated(claim: ClaimDto): void {
    this.creating.set(false);
    this.router.navigate(['/office/claims', claim.id]);
  }
}
