import { Component, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { catchError, finalize, map, of } from 'rxjs';

import { ClaimDto, ClaimStatus, CreateReceiptCommand, LookupType, ReceiptDto } from '../../../../../nswag/api-client';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { readErrorMessage, readFieldErrors } from '../../../../shared/utils/api-response.util';
import { toUtcDay } from '../../pages/quote-form/quotation-draft';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { ReceiptApiService } from '../../services/receipt-api.service';

export interface ReceiptForm {
  clientId: number | null;
  projectId: number | null;
  claimId: number | null;
  amount: number | null;
  date: Date | null;
  paymentMethodId: number | null;
  paymentReference: string;
  dueDate: Date | null;
  notes: string;
}

/** What the page already knows, e.g. "Record payment" on a claim. */
export interface ReceiptPrefill {
  clientId?: number | null;
  projectId?: number | null;
  claimId?: number | null;
  amount?: number | null;
}

export type FieldErrors = Record<string, string[]>;

/** Claims a payment can still be recorded against. */
export const OPEN_CLAIM_STATUSES: readonly ClaimStatus[] = [ClaimStatus.Due, ClaimStatus.Sent, ClaimStatus.PartiallyPaid, ClaimStatus.Overdue];

export function claimRemaining(claim: ClaimDto | undefined): number {
  return claim ? Math.max(0, (claim.amount ?? 0) - (claim.paidAmount ?? 0)) : 0;
}

export function validateReceipt(form: ReceiptForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.clientId) errors['clientid'] = ['office.receipts.errors.client'];
  if (!form.projectId) errors['projectid'] = ['office.receipts.errors.project'];
  if (form.amount == null || form.amount <= 0) errors['amount'] = ['office.receipts.errors.amount'];
  if (!form.date) errors['date'] = ['office.receipts.errors.date'];
  if (!form.paymentMethodId) errors['paymentmethodid'] = ['office.receipts.errors.method'];
  return errors;
}

/** Days go as UTC midnight so the server keeps the picked day. */
export function receiptCommand(form: ReceiptForm): CreateReceiptCommand {
  return new CreateReceiptCommand({
    clientId: form.clientId!,
    projectId: form.projectId!,
    claimId: form.claimId ?? undefined,
    amount: form.amount!,
    date: toUtcDay(form.date)!,
    paymentMethodId: form.paymentMethodId!,
    paymentReference: form.paymentReference.trim() || undefined,
    dueDate: toUtcDay(form.dueDate),
    notes: form.notes.trim() || undefined,
  });
}

interface Option { value: number; label: string }

const today = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

/** New receipt (ICON-52): from the receipts list, a project, or "Record payment" on a claim. */
@Component({
  selector: 'app-receipt-form-dialog',
  standalone: true,
  imports: [
    FormsModule, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule, SelectModule,
    TextareaModule, MoneyPipe,
  ],
  templateUrl: './receipt-form-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './receipt-form-dialog.component.scss',
})
export class ReceiptFormDialogComponent {
  private readonly receipts = inject(ReceiptApiService);
  private readonly claimsApi = inject(ClaimApiService);
  private readonly projectsApi = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);

  readonly prefill = input<ReceiptPrefill>({});
  readonly saved = output<ReceiptDto>();
  readonly closed = output<void>();

  protected readonly form = signal<ReceiptForm>({
    clientId: null, projectId: null, claimId: null, amount: null, date: today(), paymentMethodId: null,
    paymentReference: '', dueDate: null, notes: '',
  });
  protected readonly errors = signal<FieldErrors>({});
  protected readonly message = signal<string | null>(null);
  protected readonly saving = signal(false);

  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  protected readonly clientOptions = computed<Option[]>(() => (resourceValue(this.clients) ?? [])
    .filter((client) => client.id)
    .map((client) => ({ value: client.id!, label: client.representerName?.trim() || client.contactPerson?.trim() || `#${client.id}` })));

  private readonly projects = rxResource({ stream: () => this.projectsApi.list({ page: 1, size: 100 }).pipe(map((page) => page.items)) });
  /** The chosen client's projects. */
  protected readonly projectOptions = computed<Option[]>(() => {
    const clientId = this.form().clientId;
    return (resourceValue(this.projects) ?? [])
      .filter((project) => project.id && (!clientId || project.clientId === clientId || project.id === this.form().projectId))
      .map((project) => ({ value: project.id!, label: [project.projectNumber, project.title].filter(Boolean).join(' · ') || `#${project.id}` }));
  });

  private readonly methods = rxResource({ stream: () => this.lookups.get([LookupType.PaymentMethod]) });
  protected readonly methodOptions = computed<Option[]>(() => (resourceValue(this.methods)?.[LookupType.PaymentMethod] ?? [])
    .filter((method) => method.id && method.name?.trim().toLowerCase() !== 'monthly fees')
    .map((method) => ({ value: method.id!, label: method.name ?? `#${method.id}` })));

  private readonly claims = rxResource({
    params: () => this.form().projectId,
    stream: ({ params }) => params
      ? this.claimsApi.list({ page: 1, size: 100, projectId: params }).pipe(map((result) => result.page.items), catchError(() => of([])))
      : of([] as ClaimDto[]),
  });
  /** Open claims, plus the one given by the page whatever its status. */
  protected readonly claimOptions = computed<Option[]>(() => (resourceValue(this.claims) ?? [])
    .filter((claim) => claim.id && (OPEN_CLAIM_STATUSES.includes(claim.status!) || claim.id === this.prefill().claimId))
    .map((claim) => ({ value: claim.id!, label: `${claim.number || '#' + claim.id} · ${claimRemaining(claim).toFixed(3)}` })));
  protected readonly loadingClaims = computed(() => this.claims.isLoading());

  protected readonly selectedClaim = computed(() => (resourceValue(this.claims) ?? []).find((claim) => claim.id === this.form().claimId));
  protected readonly selectedRemaining = computed(() => claimRemaining(this.selectedClaim()));
  /** Paying more than the claim still needs is allowed, with a warning. */
  protected readonly overpaid = computed(() => {
    const claim = this.selectedClaim();
    const amount = this.form().amount ?? 0;
    return !!claim && amount > claimRemaining(claim);
  });

  constructor() {
    effect(() => {
      const prefill = this.prefill();
      untracked(() => this.form.set({
        ...this.form(),
        clientId: prefill.clientId ?? null,
        projectId: prefill.projectId ?? null,
        claimId: prefill.claimId ?? null,
        amount: prefill.amount ?? null,
      }));
    });

    // A project given without its client (project tab): the client comes from the project.
    effect(() => {
      const projects = resourceValue(this.projects);
      untracked(() => {
        const form = this.form();
        if (!projects || form.clientId || !form.projectId) return;
        const clientId = projects.find((project) => project.id === form.projectId)?.clientId;
        if (clientId) this.form.set({ ...form, clientId });
      });
    });
  }

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  protected patch(patch: Partial<ReceiptForm>): void {
    const next = { ...this.form(), ...patch };
    if ('clientId' in patch && patch.clientId !== this.form().clientId) {
      const project = (resourceValue(this.projects) ?? []).find((item) => item.id === next.projectId);
      if (project && patch.clientId && project.clientId !== patch.clientId) {
        next.projectId = null;
        next.claimId = null;
      }
    }
    if ('projectId' in patch && patch.projectId !== this.form().projectId) {
      next.claimId = null;
      const project = (resourceValue(this.projects) ?? []).find((item) => item.id === patch.projectId);
      if (project?.clientId) next.clientId = project.clientId;
    }
    if (patch.claimId && next.amount == null) {
      const claim = (resourceValue(this.claims) ?? []).find((item) => item.id === patch.claimId);
      if (claim) next.amount = claimRemaining(claim) || null;
    }
    this.form.set(next);
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field))));
    this.message.set(null);
  }

  protected close(): void {
    if (!this.saving()) this.closed.emit();
  }

  protected save(): void {
    if (this.saving()) return;
    const form = this.form();
    const errors = validateReceipt(form);
    this.errors.set(errors);
    this.message.set(null);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    this.receipts.create(receiptCommand(form)).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (receipt) => this.saved.emit(receipt),
      error: (error) => {
        this.errors.set(readFieldErrors(error));
        this.message.set(readErrorMessage(error));
      },
    });
  }
}
