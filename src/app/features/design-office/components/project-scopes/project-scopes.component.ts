import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { Observable, finalize, switchMap } from 'rxjs';

import {
  ProjectScopeDto,
  ProjectScopeStepDto,
  ProjectScopeStepStatus,
  SaveProjectScopeCommand,
  SaveProjectScopeStepCommand,
} from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { readFieldErrors } from '../../../../shared/utils/api-response.util';
import { toLocalDay, toUtcDay } from '../../pages/quote-form/quotation-draft';
import { ProjectScopeApiService } from '../../services/project-scope-api.service';

export interface ScopeForm {
  id?: number;
  name: string;
  description: string;
}

export interface StepForm {
  id?: number;
  scopeId: number;
  name: string;
  dateFrom: Date | null;
  dateTo: Date | null;
  status: ProjectScopeStepStatus;
  displayOrder: number | null;
}

/** Messages by field, from the form checks or from the server. */
export type FieldErrors = Record<string, string[]>;

const byOrder = (a: ProjectScopeStepDto, b: ProjectScopeStepDto) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0);

/** The backend sends 0001-01-01 for a date that was never set. */
const pickerDay = (value: Date | undefined): Date | null => {
  const day = toLocalDay(value);
  return day && day.getFullYear() >= 1900 ? day : null;
};

/** Steps in display order, each scope with the first step not completed marked as current. */
export function sortScopes(scopes: ProjectScopeDto[]): ProjectScopeDto[] {
  return scopes.map((scope) => new ProjectScopeDto({ ...scope, steps: [...(scope.steps ?? [])].sort(byOrder) }));
}

export function currentStepId(scope: ProjectScopeDto): number | undefined {
  return (scope.steps ?? []).find((step) => step.status !== ProjectScopeStepStatus.Completed)?.id;
}

export function validateStep(form: StepForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors['name'] = ['office.projectScopes.errors.name'];
  if (!form.dateFrom) errors['datefrom'] = ['office.projectScopes.errors.dateFrom'];
  if (!form.dateTo) errors['dateto'] = ['office.projectScopes.errors.dateTo'];
  if (form.dateFrom && form.dateTo && toUtcDay(form.dateTo)! < toUtcDay(form.dateFrom)!) {
    errors['dateto'] = ['office.projectScopes.errors.dateOrder'];
  }
  if (form.displayOrder == null || !Number.isInteger(form.displayOrder) || form.displayOrder < 1) {
    errors['displayorder'] = ['office.projectScopes.errors.order'];
  }
  return errors;
}

/** Scopes & stages tab of a consultation project (ICON-49). */
@Component({
  selector: 'app-project-scopes',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule,
    SelectModule, SkeletonModule, TextareaModule, LoadErrorComponent, BusinessDatePipe,
  ],
  templateUrl: './project-scopes.component.html',
  styleUrl: './project-scopes.component.scss',
})
export class ProjectScopesComponent {
  private readonly api = inject(ProjectScopeApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);

  readonly projectId = input.required<number>();
  /** The scopes after every change, so the page header can follow the current step. */
  readonly scopesChange = output<ProjectScopeDto[]>();

  protected readonly statusOptions = injectEnumOptions('projectScopeStepStatus');
  protected readonly scopes = signal<ProjectScopeDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  /** Steps whose status is being saved. */
  protected readonly savingStatus = signal<ReadonlySet<number>>(new Set());

  protected readonly scopeForm = signal<ScopeForm | null>(null);
  protected readonly stepForm = signal<StepForm | null>(null);
  protected readonly errors = signal<FieldErrors>({});
  protected readonly saving = signal(false);

  /** A new stage has no tasks yet, so it cannot start as completed. */
  protected readonly formStatusOptions = computed(() => this.stepForm()?.id
    ? this.statusOptions()
    : this.statusOptions().filter((option) => option.value !== ProjectScopeStepStatus.Completed));

  protected readonly stepScopeName = computed(() => {
    const scopeId = this.stepForm()?.scopeId;
    return this.scopes().find((scope) => scope.id === scopeId)?.name ?? '';
  });

  constructor() {
    effect(() => {
      const id = this.projectId();
      untracked(() => this.load(id));
    });
  }

  protected load(projectId = this.projectId()): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api.byProject(projectId).pipe(finalize(() => this.loading.set(false))).subscribe({
      next: (scopes) => this.setScopes(sortScopes(scopes)),
      error: () => this.failed.set(true),
    });
  }

  protected currentStepId(scope: ProjectScopeDto): number | undefined {
    return currentStepId(scope);
  }

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  // ─── Scopes ──────────────────────────────────────────────────────────

  protected newScope(): void {
    this.errors.set({});
    this.scopeForm.set({ name: '', description: '' });
  }

  protected editScope(scope: ProjectScopeDto): void {
    this.errors.set({});
    this.scopeForm.set({ id: scope.id, name: scope.name ?? '', description: scope.description ?? '' });
  }

  protected closeScope(): void {
    if (!this.saving()) this.scopeForm.set(null);
  }

  protected saveScope(): void {
    const form = this.scopeForm();
    if (!form || this.saving()) return;
    if (!form.name.trim()) {
      this.errors.set({ name: ['office.projectScopes.errors.name'] });
      return;
    }
    this.errors.set({});
    this.saving.set(true);
    const command = new SaveProjectScopeCommand({
      id: form.id, name: form.name.trim(), description: form.description.trim() || undefined, projectId: this.projectId(),
    });
    this.api.saveScope(command).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        this.scopeForm.set(null);
        const current = this.scopes();
        if (form.id) {
          // Keep the steps on screen: the update does not need to send them back.
          this.setScopes(current.map((scope) => scope.id === form.id
            ? new ProjectScopeDto({ ...scope, name: saved.name ?? command.name, description: saved.description ?? command.description })
            : scope));
        } else {
          this.setScopes([...current, new ProjectScopeDto({ ...saved, steps: [] })]);
        }
      },
      // The toast comes from the interceptor; field messages stay in the dialog.
      error: (error) => this.errors.set(readFieldErrors(error)),
    });
  }

  protected async deleteScope(scope: ProjectScopeDto): Promise<void> {
    const confirmed = await this.confirm.irreversible({
      title: this.translate.instant('office.projectScopes.deleteScopeTitle'),
      message: this.translate.instant('office.projectScopes.deleteScopeMessage', { name: scope.name, count: scope.steps?.length ?? 0 }),
      acceptLabel: this.translate.instant('common.delete'),
    });
    if (!confirmed) return;
    this.api.deleteScope(scope.id!).subscribe({
      next: () => this.setScopes(this.scopes().filter((item) => item.id !== scope.id)),
      error: () => undefined,
    });
  }

  // ─── Steps ───────────────────────────────────────────────────────────

  protected newStep(scope: ProjectScopeDto): void {
    const last = Math.max(0, ...(scope.steps ?? []).map((step) => step.displayOrder ?? 0));
    this.errors.set({});
    this.stepForm.set({
      scopeId: scope.id!, name: '', dateFrom: null, dateTo: null, status: ProjectScopeStepStatus.NotStarted, displayOrder: last + 1,
    });
  }

  protected editStep(step: ProjectScopeStepDto): void {
    this.errors.set({});
    this.stepForm.set({
      id: step.id,
      scopeId: step.projectScopeId!,
      name: step.name ?? '',
      dateFrom: pickerDay(step.dateFrom),
      dateTo: pickerDay(step.dateTo),
      status: step.status ?? ProjectScopeStepStatus.NotStarted,
      displayOrder: step.displayOrder ?? 1,
    });
  }

  /** A field's message goes away once the field changes. */
  protected patchStep(patch: Partial<StepForm>): void {
    const form = this.stepForm();
    if (!form) return;
    this.stepForm.set({ ...form, ...patch });
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    const errors = Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field)));
    this.errors.set(errors);
  }

  protected patchScope(patch: Partial<ScopeForm>): void {
    const form = this.scopeForm();
    if (!form) return;
    this.scopeForm.set({ ...form, ...patch });
    if ('name' in patch) this.errors.set({});
  }

  protected closeStep(): void {
    if (!this.saving()) this.stepForm.set(null);
  }

  protected saveStep(): void {
    const form = this.stepForm();
    if (!form || this.saving()) return;
    const errors = validateStep(form);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    this.sendStep(form).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.stepForm.set(null);
        this.reloadSteps(form.scopeId);
      },
      error: (error) => {
        const errors = readFieldErrors(error);
        this.errors.set(errors);
        // No field messages: part of it may be saved (the details, but not the completion),
        // so show the scope as it is on the server.
        if (!Object.keys(errors).length) this.reloadSteps(form.scopeId);
      },
    });
  }

  /** Saves the new status at once and puts the old one back if the server refuses. */
  protected changeStatus(step: ProjectScopeStepDto, status: ProjectScopeStepStatus): void {
    if (!step.id || status === step.status) return;
    const previous = step.status;
    this.replaceStep(new ProjectScopeStepDto({ ...step, status }));
    this.savingStatus.set(new Set([...this.savingStatus(), step.id]));
    const form: StepForm = {
      id: step.id, scopeId: step.projectScopeId!, name: step.name ?? '', status, displayOrder: step.displayOrder ?? 1,
      dateFrom: pickerDay(step.dateFrom), dateTo: pickerDay(step.dateTo),
    };
    const request = status === ProjectScopeStepStatus.Completed ? this.api.completeStep(step.id) : this.api.saveStep(this.stepCommand(form));
    request.pipe(finalize(() => {
      const next = new Set(this.savingStatus());
      next.delete(step.id!);
      this.savingStatus.set(next);
    })).subscribe({
      error: () => {
        this.replaceStep(new ProjectScopeStepDto({ ...step, status: previous }));
        // The change may have been saved even though the reply was lost.
        this.reloadSteps(step.projectScopeId!);
      },
    });
  }

  protected async deleteStep(step: ProjectScopeStepDto): Promise<void> {
    if (!(await this.confirm.delete(step.name || `#${step.id}`))) return;
    this.api.deleteStep(step.id!).subscribe({
      next: () => this.setScopes(this.scopes().map((scope) => scope.id === step.projectScopeId
        ? new ProjectScopeDto({ ...scope, steps: (scope.steps ?? []).filter((item) => item.id !== step.id) })
        : scope)),
      error: () => undefined,
    });
  }

  /** Completing an open stage takes two requests: its details with the old status, then the completion. */
  private sendStep(form: StepForm): Observable<ProjectScopeStepDto> {
    const saved = this.scopes().flatMap((scope) => scope.steps ?? []).find((step) => step.id === form.id);
    const completing = !!form.id && form.status === ProjectScopeStepStatus.Completed && saved?.status !== ProjectScopeStepStatus.Completed;
    if (!completing) return this.api.saveStep(this.stepCommand(form));
    const details = this.stepCommand({ ...form, status: saved?.status ?? ProjectScopeStepStatus.NotStarted });
    return this.api.saveStep(details).pipe(switchMap(() => this.api.completeStep(form.id!)));
  }

  private stepCommand(form: StepForm): SaveProjectScopeStepCommand {
    return new SaveProjectScopeStepCommand({
      id: form.id,
      name: form.name.trim(),
      projectScopeId: form.scopeId,
      displayOrder: form.displayOrder ?? 1,
      dateFrom: toUtcDay(form.dateFrom),
      dateTo: toUtcDay(form.dateTo),
      status: form.status,
    });
  }

  /** Only the scope that changed is read again. */
  private reloadSteps(scopeId: number): void {
    this.api.stepsOf(scopeId).subscribe({
      next: (steps) => this.setScopes(this.scopes().map((scope) => scope.id === scopeId
        ? new ProjectScopeDto({ ...scope, steps: [...steps].sort(byOrder) })
        : scope)),
      error: () => undefined,
    });
  }

  private replaceStep(step: ProjectScopeStepDto): void {
    this.setScopes(this.scopes().map((scope) => scope.id === step.projectScopeId
      ? new ProjectScopeDto({ ...scope, steps: (scope.steps ?? []).map((item) => item.id === step.id ? step : item) })
      : scope));
  }

  private setScopes(scopes: ProjectScopeDto[]): void {
    this.scopes.set(scopes);
    this.scopesChange.emit(scopes);
  }
}
