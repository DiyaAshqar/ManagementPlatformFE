import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { Subject, catchError, map, of, switchMap, tap } from 'rxjs';

import { ReceiptDto } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { ReceiptApiService } from '../../services/receipt-api.service';
import { ReceiptFormDialogComponent } from '../receipt-form-dialog/receipt-form-dialog.component';

/** Total received, for the header line. */
export function receivedTotal(receipts: readonly ReceiptDto[]): number {
  return receipts.reduce((sum, receipt) => sum + (receipt.amount ?? 0), 0);
}

/** The API sends claimId 0 for a payment on account. */
export function linkedClaimId(receipt: ReceiptDto): number | null {
  return receipt.claimId ? receipt.claimId : null;
}

/** Receipts (ICON-52): every receipt, or one project's receipts in its "Receipts" tab. */
@Component({
  selector: 'app-receipts-list',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DialogModule, SelectModule, TableModule, TooltipModule,
    LoadErrorComponent, ReceiptFormDialogComponent, BusinessDatePipe, MoneyPipe,
  ],
  templateUrl: './receipts-list.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './receipts-list.component.scss',
})
export class ReceiptsListComponent {
  private readonly api = inject(ReceiptApiService);
  private readonly claimsApi = inject(ClaimApiService);
  private readonly projectsApi = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  /** Set inside a project: the project filter and column are hidden. */
  readonly projectId = input<number | null>(null);
  /** Client given by the page (e.g. ?client= on the receipts page). */
  readonly clientId = input<number | null>(null);
  /** A receipt was added or removed: the page may refresh its totals. */
  readonly changed = output<void>();

  protected readonly clientFilter = signal<number | null>(null);
  protected readonly projectFilter = signal<number | null>(null);

  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  protected readonly clientOptions = computed(() => (resourceValue(this.clients) ?? [])
    .filter((client) => client.id)
    .map((client) => ({ value: client.id!, label: client.representerName?.trim() || client.contactPerson?.trim() || `#${client.id}` })));
  private readonly projects = rxResource({
    params: () => this.projectId(),
    stream: ({ params }) => params ? of([]) : this.projectsApi.list({ page: 1, size: 100 }).pipe(map((page) => page.items)),
  });
  protected readonly projectOptions = computed(() => {
    const clientId = this.clientFilter();
    return (resourceValue(this.projects) ?? [])
      .filter((project) => project.id && (!clientId || project.clientId === clientId))
      .map((project) => ({ value: project.id!, label: [project.projectNumber, project.title].filter(Boolean).join(' · ') || `#${project.id}` }));
  });

  /** Claim numbers: the list only sends the claim id. */
  private readonly claims = rxResource({
    params: () => this.projectId(),
    stream: ({ params }) => this.claimsApi.list({ page: 1, size: 100, projectId: params ?? undefined }).pipe(
      map((result) => result.page.items), catchError(() => of([]))),
  });
  private readonly claimNumbers = computed(() => new Map((resourceValue(this.claims) ?? []).map((claim) => [claim.id, claim.number])));

  protected readonly receipts = signal<ReceiptDto[]>([]);
  protected readonly total = computed(() => receivedTotal(this.receipts()));
  protected readonly loading = signal(true);
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly creating = signal(false);
  protected readonly viewing = signal<ReceiptDto | null>(null);
  protected readonly deletingId = signal<number | null>(null);
  /** The new receipt starts on the project, or the client, being looked at. */
  protected readonly prefill = computed(() => ({ projectId: this.projectId() ?? this.projectFilter(), clientId: this.clientFilter() }));
  protected readonly hasFilters = computed(() => !!(this.clientFilter() || this.projectFilter()));

  private readonly load$ = new Subject<void>();

  constructor() {
    this.load$.pipe(
      tap(() => this.loading.set(true)),
      switchMap(() => this.api.list({
        projectId: this.projectId() ?? this.projectFilter(),
        clientId: this.clientFilter(),
      }).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((items) => {
      this.loading.set(false);
      this.failed.set(!items);
      if (!items) return;
      this.loaded.set(true);
      this.receipts.set(items);
    });

    effect(() => {
      this.projectId();
      const clientId = this.clientId();
      untracked(() => {
        if (clientId) this.clientFilter.set(clientId);
        this.load$.next();
      });
    });
  }

  protected claimNumber(receipt: ReceiptDto): string | null {
    const id = linkedClaimId(receipt);
    return id ? this.claimNumbers().get(id) || `#${id}` : null;
  }

  protected linkedClaimId(receipt: ReceiptDto): number | null {
    return linkedClaimId(receipt);
  }

  protected setClient(clientId: number | null): void {
    this.clientFilter.set(clientId);
    const project = (resourceValue(this.projects) ?? []).find((item) => item.id === this.projectFilter());
    if (clientId && project && project.clientId !== clientId) this.projectFilter.set(null);
    this.load$.next();
  }

  protected setProject(projectId: number | null): void {
    this.projectFilter.set(projectId);
    this.load$.next();
  }

  protected clearFilters(): void {
    this.clientFilter.set(null);
    this.projectFilter.set(null);
    this.load$.next();
  }

  protected retry(): void {
    this.load$.next();
  }

  protected newReceipt(): void {
    this.creating.set(true);
  }


  protected onSaved(): void {
    this.creating.set(false);
    this.claims.reload();
    this.load$.next();
    this.changed.emit();
  }

  protected async remove(receipt: ReceiptDto): Promise<void> {
    if (!receipt.id || this.deletingId()) return;
    const name = this.translate.instant('office.receipts.receiptName', { amount: (receipt.amount ?? 0).toFixed(3), client: receipt.clientName ?? '' });
    if (!(await this.confirm.delete(name))) return;
    this.deletingId.set(receipt.id);
    this.api.delete(receipt.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        if (this.viewing()?.id === receipt.id) this.viewing.set(null);
        this.claims.reload();
        this.load$.next();
        this.changed.emit();
      },
      error: () => this.deletingId.set(null),
    });
  }
}
