import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { Subscription, finalize } from 'rxjs';

import { AttachmentType, QuotationDto, QuotationStatus, QuotationTermType } from '../../../../../nswag/api-client';
import { DocumentsTableComponent } from '../../../../shared/components/documents-table/documents-table.component';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { PdfService } from '../../../../shared/services/pdf.service';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { QuotationApiService } from '../../services/quotation-api.service';
import { EDITABLE_STATUSES } from '../quote-form/quotation-draft';

/**
 * Status moves offered for each status. The backend decides: when it refuses a move
 * (on dev it still refuses Prepared and Expired), its message is shown and the dialog stays open.
 */
export const STATUS_ACTIONS: Readonly<Partial<Record<QuotationStatus, readonly QuotationStatus[]>>> = {
  [QuotationStatus.Draft]: [QuotationStatus.Prepared, QuotationStatus.Sent],
  [QuotationStatus.Prepared]: [QuotationStatus.Sent],
  [QuotationStatus.Sent]: [QuotationStatus.Approved, QuotationStatus.ChangesRequested, QuotationStatus.Rejected, QuotationStatus.Expired],
};

/** A new revision answers the client's response. */
export const REVISABLE: readonly (QuotationStatus | undefined)[] = [
  QuotationStatus.ChangesRequested, QuotationStatus.Rejected, QuotationStatus.Expired,
];

/** Client responses keep the client's note; sending keeps the revision notes. */
const CLIENT_RESPONSES: readonly QuotationStatus[] = [QuotationStatus.Approved, QuotationStatus.Rejected, QuotationStatus.ChangesRequested];

/** Quotation details (ICON-47): read-only view with the lifecycle actions. */
@Component({
  selector: 'app-office-quote-details',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DialogModule, SkeletonModule, TextareaModule,
    DocumentsTableComponent, LoadErrorComponent, StatusBadgeComponent, BusinessDatePipe, EnumLabelPipe, MoneyPipe,
  ],
  templateUrl: './quote-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './quote-details.component.scss',
})
export class OfficeQuoteDetailsComponent {
  private readonly api = inject(QuotationApiService);
  private readonly lookups = inject(LookupService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  protected readonly pdf = inject(PdfService);
  private readonly route = inject(ActivatedRoute);
  private routeId = 0;

  protected readonly attachmentType = AttachmentType.Quotation;
  protected readonly TermType = QuotationTermType;

  protected readonly quotation = signal<QuotationDto | null>(null);
  protected readonly revisions = signal<QuotationDto[]>([]);
  protected readonly loadFailed = signal(false);
  protected readonly notFound = signal(false);
  /** The action running, so its button shows a spinner and the others wait. */
  protected readonly busy = signal<string | null>(null);

  /** The status chosen in the dialog; null while it is closed. */
  protected readonly pendingStatus = signal<QuotationStatus | null>(null);
  protected note = '';

  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  protected readonly clientName = computed(() => {
    const id = this.quotation()?.clientId;
    const client = (resourceValue(this.clients) ?? []).find((item) => item.id === id);
    return client?.contactPerson?.trim() || (id ? `#${id}` : '—');
  });

  protected readonly statusActions = computed(() => STATUS_ACTIONS[this.quotation()?.status as QuotationStatus] ?? []);
  protected readonly canEdit = computed(() => EDITABLE_STATUSES.includes(this.quotation()?.status));
  protected readonly canRevise = computed(() => REVISABLE.includes(this.quotation()?.status));
  /** The project made from this quotation. */
  protected readonly projectId = computed(() => this.quotation()?.projectId || null);
  protected readonly canConvert = computed(() => this.quotation()?.status === QuotationStatus.Approved && !this.projectId());
  protected readonly isClientResponse = computed(() => {
    const status = this.pendingStatus();
    return !!status && CLIENT_RESPONSES.includes(status);
  });

  protected readonly scopes = computed(() => (this.quotation()?.scopes ?? []).map((scope) => ({
    ...scope,
    steps: [...(scope.steps ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
    officeDuties: [...(scope.officeDuties ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
  })));
  protected readonly stepNames = computed(() => new Map(this.scopes().flatMap((scope) =>
    scope.steps.map((step) => [step.id, [scope.name, step.name].filter(Boolean).join(' · ')] as const))));
  protected readonly payments = computed(() =>
    [...(this.quotation()?.paymentTerms ?? [])].sort((a, b) => (a.paymentOrder ?? 0) - (b.paymentOrder ?? 0)));

  private revisionsRequest?: Subscription;

  constructor() {
    // The timeline links to other revisions on this same route, so follow the id as it changes.
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.routeId = Number(params.get('id'));
      this.quotation.set(null);
      this.revisions.set([]);
      this.pendingStatus.set(null);
      this.load();
    });
  }

  protected termsOf(type: QuotationTermType) {
    return [...(this.quotation()?.terms ?? [])]
      .filter((term) => term.type === type)
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  }

  protected currency(): string | null {
    const code = this.quotation()?.financialDetails?.currencyCode;
    return code && code !== 'JOD' ? code : null;
  }

  protected paymentAmount(percentage: number | undefined): number {
    const total = this.quotation()?.financialDetails?.totalAmount ?? 0;
    return Math.round(total * (percentage ?? 0) * 10) / 1000;
  }

  protected load(): void {
    this.loadFailed.set(false);
    this.notFound.set(false);
    if (!Number.isInteger(this.routeId) || this.routeId <= 0) {
      this.notFound.set(true);
      return;
    }
    this.api.get(this.routeId).subscribe({
      next: (quotation) => this.show(quotation),
      // The backend answers an unknown id with `succeeded: false`.
      error: (error: unknown) => (error instanceof ApiResponseError ? this.notFound : this.loadFailed).set(true),
    });
  }

  // ─── Status ────────────────────────────────────────────────────────────────
  protected openStatus(status: QuotationStatus): void {
    this.note = '';
    this.pendingStatus.set(status);
  }

  protected closeStatus(): void {
    if (!this.busy()) this.pendingStatus.set(null);
  }

  protected submitStatus(): void {
    const quotation = this.quotation();
    const status = this.pendingStatus();
    if (!quotation?.id || !status || this.busy()) return;
    const note = this.note.trim() || undefined;
    this.busy.set('status');
    this.api.updateStatus(quotation.id, status, this.isClientResponse() ? { clientResponseNote: note } : { revisionNotes: note })
      .pipe(finalize(() => this.busy.set(null)))
      .subscribe({
        next: (updated) => {
          this.pendingStatus.set(null);
          // The returned quotation has no land, pricing, scopes, terms or payments, so read it again.
          this.api.get(quotation.id!).subscribe({
            next: (fresh) => this.show(fresh),
            error: () => this.show(updated),
          });
        },
        // A refused transition comes back with the server's message as a toast; the dialog stays open.
        error: () => undefined,
      });
  }

  // ─── Revisions, PDF, convert ──────────────────────────────────────────────
  /** The new revision opens in the form, ready to edit. */
  protected createRevision(): void {
    const id = this.quotation()?.id;
    if (!id || this.busy()) return;
    this.busy.set('revision');
    this.api.createRevision(id).pipe(finalize(() => this.busy.set(null))).subscribe({
      next: (revision) => this.router.navigate(['/office/quotes', revision.id]),
      error: () => undefined,
    });
  }

  protected openPdf(revision?: number): void {
    const quotation = this.quotation();
    if (!quotation?.id) return;
    this.pdf.open(this.pdfKey(revision), this.api.pdf(quotation.id, revision), this.pdfName(revision));
  }

  protected downloadPdf(revision?: number): void {
    const quotation = this.quotation();
    if (!quotation?.id) return;
    this.pdf.download(this.pdfKey(revision), this.api.pdf(quotation.id, revision), this.pdfName(revision));
  }

  protected pdfKey(revision?: number): string {
    return `quotation-${this.quotation()?.id}-${revision ?? 'current'}`;
  }

  protected async convert(): Promise<void> {
    const quotation = this.quotation();
    if (!quotation?.id || this.busy()) return;
    const accepted = await this.confirm.irreversible({
      title: this.translate.instant('office.quotationDetails.convertTitle'),
      message: this.translate.instant('office.quotationDetails.convertMessage', { ref: quotation.referenceNumber ?? '' }),
      acceptLabel: this.translate.instant('office.quotationDetails.convert'),
    });
    if (!accepted) return;
    this.busy.set('convert');
    this.api.convertToProject(quotation.id).pipe(finalize(() => this.busy.set(null))).subscribe({
      next: (project) => this.router.navigate(['/office/projects', project.id]),
      error: () => undefined,
    });
  }

  private pdfName(revision?: number): string {
    const quotation = this.quotation();
    const reference = quotation?.referenceNumber || `quotation-${quotation?.id}`;
    return revision == null ? reference : `${reference.replace(/-R\d+$/i, '')}-Rev${revision}`;
  }

  private show(quotation: QuotationDto): void {
    this.quotation.set(quotation);
    this.revisionsRequest?.unsubscribe();
    this.revisionsRequest = this.api.revisions(quotation).subscribe({
      next: (revisions) => this.revisions.set(revisions.some((item) => item.id === quotation.id)
        ? revisions.map((item) => (item.id === quotation.id ? quotation : item))
        : [...revisions, quotation].sort((a, b) => (a.revisionNumber ?? 0) - (b.revisionNumber ?? 0))),
      // The timeline then shows only this revision.
      error: () => this.revisions.set([quotation]),
    });
  }
}
