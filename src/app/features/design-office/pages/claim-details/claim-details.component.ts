import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { Observable, finalize } from 'rxjs';

import {
  AddClaimAdjustmentCommand,
  ClaimAdjustmentDto,
  ClaimAdjustmentType,
  ClaimDetailsDto,
  ClaimDto,
  ClaimStatus,
  UpdateClaimAdjustmentCommand,
} from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { EnumLabelPipe, injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { PdfService } from '../../../../shared/services/pdf.service';
import { ApiResponseError, readErrorMessage, readFieldErrors } from '../../../../shared/utils/api-response.util';
import { toLocalDay } from '../../pages/quote-form/quotation-draft';
import { ReceiptFormDialogComponent, ReceiptPrefill } from '../../components/receipt-form-dialog/receipt-form-dialog.component';
import { ClaimApiService } from '../../services/claim-api.service';

export interface AdjustmentForm {
  /** Set when a saved adjustment is being edited. */
  id?: number;
  type: ClaimAdjustmentType | null;
  amount: number | null;
  note: string;
}

export type FieldErrors = Record<string, string[]>;

/** A discount is taken off the claim, so it is entered as a positive amount; the other types add their amount, which may be negative. */
export function validateAdjustment(form: AdjustmentForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.type) errors['type'] = ['office.claimDetails.errors.type'];
  if (form.amount == null || form.amount === 0) errors['amount'] = ['office.claimDetails.errors.amount'];
  else if (form.type === ClaimAdjustmentType.Discount && form.amount < 0) errors['amount'] = ['office.claimDetails.errors.discount'];
  if (!form.note.trim()) errors['note'] = ['office.claimDetails.errors.note'];
  return errors;
}

/** How the adjustment changes the claim amount: a discount lowers it. */
export function adjustmentEffect(type: ClaimAdjustmentType | undefined, amount: number | undefined): number {
  const value = amount ?? 0;
  return type === ClaimAdjustmentType.Discount ? -value : value;
}

/** The API answers an unknown claim with HTTP 404 and a failed envelope. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiResponseError || (error as { status?: number } | null)?.status === 404;
}

/** Statuses where the claim is closed and its due date no longer matters. */
const CLOSED: readonly ClaimStatus[] = [ClaimStatus.Paid, ClaimStatus.Cancelled];

/** A scheduled claim is not due yet, so it cannot go to the client. */
const SENDABLE: readonly ClaimStatus[] = [ClaimStatus.Due, ClaimStatus.Overdue];

/** An overdue claim keeps its status after it is sent, so the sent date is what tells. */
export function canSendClaim(claim: ClaimDetailsDto | null): boolean {
  return !!claim && !claim.sentAt && SENDABLE.includes(claim.status as ClaimStatus);
}

/** A claim with a payment cannot be cancelled. */
export function canCancelClaim(claim: ClaimDetailsDto | null): boolean {
  return !!claim && !CLOSED.includes(claim.status as ClaimStatus) && !claim.paidAmount;
}

/** Claim details (ICON-51): header, contract basis, adjustments, receipts, timeline, due date and PDF. */
@Component({
  selector: 'app-office-claim-details',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, SelectModule,
    SkeletonModule, TextareaModule, LoadErrorComponent, ReceiptFormDialogComponent, StatusBadgeComponent, BusinessDatePipe, EnumLabelPipe, MoneyPipe,
  ],
  templateUrl: './claim-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './claim-details.component.scss',
})
export class OfficeClaimDetailsComponent {
  private readonly api = inject(ClaimApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);
  protected readonly pdf = inject(PdfService);

  protected readonly adjustmentTypes = injectEnumOptions('claimAdjustmentType');
  protected readonly claimId = signal(0);
  protected readonly claim = signal<ClaimDetailsDto | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly notFound = signal(false);

  protected readonly adjustment = signal<AdjustmentForm | null>(null);
  protected readonly dueDate = signal<Date | null | undefined>(undefined);
  protected readonly errors = signal<FieldErrors>({});
  protected readonly message = signal<string | null>(null);
  protected readonly saving = signal(false);
  /** "Record payment": the receipt form, filled from the claim. */
  protected readonly payment = signal<ReceiptPrefill | null>(null);

  protected readonly closed = computed(() => CLOSED.includes(this.claim()?.status as ClaimStatus));
  protected readonly canSend = computed(() => canSendClaim(this.claim()));
  protected readonly canCancel = computed(() => canCancelClaim(this.claim()));
  /** Null for a cancelled claim: nothing is owed on it. */
  protected readonly remainingAmount = computed(() => {
    const claim = this.claim();
    if (!claim) return 0;
    if (claim.status === ClaimStatus.Cancelled) return null;
    return claim.remainingAmount ?? Math.max(0, (claim.amount ?? 0) - (claim.paidAmount ?? 0));
  });
  protected readonly adjustmentsTotal = computed(() =>
    (this.claim()?.adjustments ?? []).reduce((sum, item) => sum + adjustmentEffect(item.type, item.amount), 0));
  protected readonly timeline = computed(() =>
    [...(this.claim()?.timeline ?? [])].sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0)));

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.claimId.set(Number(params.get('id')));
      this.load();
    });
  }

  protected load(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.notFound.set(false);
    this.api.get(this.claimId()).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (claim) => this.claim.set(claim),
      error: (error) => {
        const missing = isNotFound(error);
        this.notFound.set(missing);
        this.loadFailed.set(!missing);
      },
    });
  }

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  protected eventLabel(event: string | undefined): string {
    const key = `office.claimDetails.events.${event}`;
    const label = this.translate.instant(key);
    return label === key ? (event ?? '').replace(/([a-z])([A-Z])/g, '$1 $2') : label;
  }

  protected adjustmentEffect(type: ClaimAdjustmentType | undefined, amount: number | undefined): number {
    return adjustmentEffect(type, amount);
  }

  protected downloadPdf(): void {
    const claim = this.claim();
    if (claim?.id) this.pdf.download(`claim-${claim.id}`, this.api.pdf(claim.id), claim.number || `claim-${claim.id}`);
  }

  // ─── Send and cancel ─────────────────────────────────────────────────

  protected send(): void {
    if (this.canSend()) this.reloadAfter(this.api.send(this.claimId()));
  }

  protected async cancelClaim(): Promise<void> {
    if (!this.canCancel()) return;
    const confirmed = await this.confirm.irreversible({
      title: this.translate.instant('office.claimDetails.cancelClaim'),
      message: this.translate.instant('office.claimDetails.cancelMessage', { number: this.claim()?.number }),
      acceptLabel: this.translate.instant('office.claimDetails.cancelConfirm'),
    });
    if (confirmed) this.reloadAfter(this.api.cancel(this.claimId()));
  }

  private reloadAfter(request: Observable<ClaimDto | ClaimAdjustmentDto>): void {
    if (this.saving()) return;
    this.saving.set(true);
    // Read again after a refusal too: the claim may have changed since it was opened.
    request.pipe(finalize(() => this.saving.set(false))).subscribe({ next: () => this.load(), error: () => this.load() });
  }

  // ─── Receipt ───────────────────────────────────────────────────────

  protected recordPayment(): void {
    const claim = this.claim();
    if (!claim) return;
    this.payment.set({ clientId: claim.clientId, projectId: claim.projectId, claimId: claim.id, amount: this.remainingAmount() || null });
  }

  protected onPaymentSaved(): void {
    this.payment.set(null);
    // The paid amount and the status are worked out by the server.
    this.load();
  }

  // ─── Adjustment ──────────────────────────────────────────────────────

  protected openAdjustment(): void {
    this.errors.set({});
    this.message.set(null);
    this.adjustment.set({ type: null, amount: null, note: '' });
  }

  protected editAdjustment(item: ClaimAdjustmentDto): void {
    this.errors.set({});
    this.message.set(null);
    this.adjustment.set({ id: item.id, type: item.type ?? null, amount: item.amount ?? null, note: item.note ?? '' });
  }

  protected async deleteAdjustment(item: ClaimAdjustmentDto): Promise<void> {
    if (!item.id || this.saving()) return;
    const type = this.adjustmentTypes().find((option) => option.value === item.type)?.label ?? '';
    const confirmed = await this.confirm.irreversible({
      title: this.translate.instant('office.claimDetails.deleteAdjustment'),
      message: this.translate.instant('office.claimDetails.deleteAdjustmentMessage', { type, note: item.note ?? '' }),
      acceptLabel: this.translate.instant('common.delete'),
    });
    if (confirmed) this.reloadAfter(this.api.deleteAdjustment(this.claimId(), item.id));
  }

  protected patchAdjustment(patch: Partial<AdjustmentForm>): void {
    const form = this.adjustment();
    if (!form) return;
    this.adjustment.set({ ...form, ...patch });
    const changed = Object.keys(patch);
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field))));
    this.message.set(null);
  }

  protected saveAdjustment(): void {
    const form = this.adjustment();
    if (!form || this.saving()) return;
    const errors = validateAdjustment(form);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    const values = { type: form.type!, amount: form.amount!, note: form.note.trim() };
    const request = form.id
      ? this.api.updateAdjustment(this.claimId(), form.id, new UpdateClaimAdjustmentCommand(values))
      : this.api.addAdjustment(this.claimId(), new AddClaimAdjustmentCommand(values));
    request.pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.adjustment.set(null);
        // The claim amount is worked out by the server: read it again.
        this.load();
      },
      error: (error) => this.showErrors(error),
    });
  }

  // ─── Due date ────────────────────────────────────────────────────────

  protected openDueDate(): void {
    this.errors.set({});
    this.message.set(null);
    this.dueDate.set(toLocalDay(this.claim()?.dueDate));
  }

  protected setDueDate(day: Date | null): void {
    this.dueDate.set(day);
    this.errors.set({});
    this.message.set(null);
  }

  protected closeDueDate(): void {
    if (!this.saving()) this.dueDate.set(undefined);
  }

  protected saveDueDate(): void {
    const day = this.dueDate();
    if (this.saving()) return;
    if (!day) {
      this.errors.set({ duedate: ['office.claims.errors.dueDate'] });
      return;
    }
    this.saving.set(true);
    this.api.updateDueDate(this.claimId(), day).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.dueDate.set(undefined);
        this.load();
      },
      error: (error) => this.showErrors(error),
    });
  }

  private showErrors(error: unknown): void {
    this.errors.set(readFieldErrors(error));
    this.message.set(readErrorMessage(error));
  }
}
