import { Component, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { SelectModule } from 'primeng/select';
import { Observable, finalize, of, switchMap } from 'rxjs';

import {
  ClaimDto,
  ClaimType,
  CreateClaimCommand,
  GetProjectDto,
  QuotationPaymentTermDto,
} from '../../../../../nswag/api-client';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { readErrorMessage, readFieldErrors } from '../../../../shared/utils/api-response.util';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService, projectSteps } from '../../services/office-project-api.service';
import { QuotationApiService } from '../../services/quotation-api.service';

export interface ClaimForm {
  projectId: number | null;
  type: ClaimType;
  paymentTermId: number | null;
  stepId: number | null;
  amount: number | null;
  dueDate: Date | null;
}

export type FieldErrors = Record<string, string[]>;

interface Option { value: number; label: string }

/** A scheduled claim needs both the payment term and the stage (the backend refuses one without the other); an additional claim needs its amount. */
export function validateClaim(form: ClaimForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.projectId) errors['projectid'] = ['office.claims.errors.project'];
  if (form.type === ClaimType.ScheduledPayment) {
    if (!form.paymentTermId) errors['quotationpaymenttermid'] = ['office.claims.errors.paymentTerm'];
    if (!form.stepId) errors['projectscopestepid'] = ['office.claims.errors.stage'];
  } else if (form.amount == null || form.amount <= 0) {
    errors['amount'] = ['office.claims.errors.amount'];
  }
  if (!form.dueDate) errors['duedate'] = ['office.claims.errors.dueDate'];
  return errors;
}

export function claimCommand(form: ClaimForm): CreateClaimCommand {
  const scheduled = form.type === ClaimType.ScheduledPayment;
  return new CreateClaimCommand({
    projectId: form.projectId!,
    type: form.type,
    quotationPaymentTermId: scheduled ? form.paymentTermId ?? undefined : undefined,
    projectScopeStepId: scheduled ? form.stepId ?? undefined : undefined,
    amount: scheduled ? undefined : form.amount ?? undefined,
    // A local day: the client sends it as yyyy-mm-dd.
    dueDate: form.dueDate ?? undefined,
  });
}

const sameName = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Create claim (ICON-51), from the claims list, a project or a stage page. */
@Component({
  selector: 'app-create-claim-dialog',
  standalone: true,
  imports: [FormsModule, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, SelectModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './create-claim-dialog.component.html',
})
export class CreateClaimDialogComponent {
  private readonly claims = inject(ClaimApiService);
  private readonly projects = inject(OfficeProjectApiService);
  private readonly quotations = inject(QuotationApiService);

  /** Fixed project (project tab or stage page); without it the dialog lists the projects. */
  readonly projectId = input<number | null>(null);
  /** Preselected stage (stage page). */
  readonly stageId = input<number | null>(null);
  readonly created = output<ClaimDto>();
  readonly closed = output<void>();

  protected readonly typeOptions = injectEnumOptions('claimType');
  protected readonly projectOptions = signal<Option[]>([]);
  protected readonly project = signal<GetProjectDto | null>(null);
  protected readonly terms = signal<QuotationPaymentTermDto[]>([]);
  protected readonly loadingProject = signal(false);

  protected readonly form = signal<ClaimForm>({
    projectId: null, type: ClaimType.ScheduledPayment, paymentTermId: null, stepId: null, amount: null, dueDate: null,
  });
  protected readonly errors = signal<FieldErrors>({});
  protected readonly message = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly scheduled = computed(() => this.form().type === ClaimType.ScheduledPayment);
  protected readonly stepOptions = computed<Option[]>(() => {
    const project = this.project();
    return project ? projectSteps(project).map(({ scope, step }) => ({
      value: step.id!, label: scope?.name ? `${scope.name} · ${step.name}` : step.name ?? `#${step.id}`,
    })) : [];
  });
  protected readonly termOptions = computed<Option[]>(() => this.terms()
    .filter((term) => term.id)
    .map((term) => ({ value: term.id!, label: `${term.name ?? '#' + term.id} · ${term.percentage ?? 0}%` })));

  constructor() {
    effect(() => {
      const projectId = this.projectId();
      const stageId = this.stageId();
      untracked(() => {
        if (projectId) {
          this.form.set({ ...this.form(), projectId, stepId: stageId });
          this.loadProject(projectId);
        } else {
          this.projects.list({ page: 1, size: 100 }).subscribe({
            next: (page) => this.projectOptions.set(page.items.filter((p) => p.id).map((p) => ({
              value: p.id!, label: [p.projectNumber, p.title].filter(Boolean).join(' · ') || `#${p.id}`,
            }))),
            error: () => undefined,
          });
        }
      });
    });
  }

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  protected patch(patch: Partial<ClaimForm>): void {
    const next = { ...this.form(), ...patch };
    // The payment term and the stage usually share a name: picking one suggests the other.
    const steps = this.project() ? projectSteps(this.project()!).map(({ step }) => step) : [];
    if (patch.stepId && !next.paymentTermId) {
      const stepName = steps.find((step) => step.id === patch.stepId)?.name;
      next.paymentTermId = this.terms().find((term) => sameName(term.name, stepName))?.id ?? null;
    }
    if (patch.paymentTermId && !next.stepId) {
      const termName = this.terms().find((term) => term.id === patch.paymentTermId)?.name;
      next.stepId = steps.find((step) => sameName(step.name, termName))?.id ?? null;
    }
    this.form.set(next);
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    const map: Record<string, string> = { paymenttermid: 'quotationpaymenttermid', stepid: 'projectscopestepid' };
    const fields = changed.map((key) => map[key] ?? key);
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !fields.includes(field))));
    this.message.set(null);
    if ('projectId' in patch && patch.projectId) {
      this.form.set({ ...this.form(), paymentTermId: null, stepId: null });
      this.loadProject(patch.projectId);
    }
  }

  protected close(): void {
    if (!this.saving()) this.closed.emit();
  }

  protected save(): void {
    const form = this.form();
    if (this.saving()) return;
    const errors = validateClaim(form);
    this.errors.set(errors);
    this.message.set(null);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    this.claims.create(claimCommand(form)).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (claim) => this.created.emit(claim),
      error: (error) => {
        this.errors.set(readFieldErrors(error));
        this.message.set(readErrorMessage(error));
      },
    });
  }

  private loadProject(projectId: number): void {
    this.loadingProject.set(true);
    this.project.set(null);
    this.terms.set([]);
    this.projects.get(projectId).pipe(
      switchMap((project): Observable<QuotationPaymentTermDto[]> => {
        this.project.set(project);
        return project.quotationId
          ? this.quotations.get(project.quotationId).pipe(switchMap((quotation) => of(quotation.paymentTerms ?? [])))
          : of([]);
      }),
      finalize(() => this.loadingProject.set(false)),
    ).subscribe({
      next: (terms) => {
        this.terms.set([...terms].sort((a, b) => (a.paymentOrder ?? 0) - (b.paymentOrder ?? 0)));
        // A stage given by the page picks its payment term.
        const stepId = this.form().stepId;
        if (stepId && !this.form().paymentTermId) this.patch({ stepId });
      },
      error: () => undefined,
    });
  }
}
