import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { rxResource } from '@angular/core/rxjs-interop';
import { Component, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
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
  CreateProjectScopeFromTemplateCommand,
  ProjectScopeDto,
  ProjectScopeStepDto,
  ProjectScopeStepStatus,
  SaveProjectScopeCommand,
  SaveProjectScopeStepCommand,
  TemplateStepDto,
} from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { readFieldErrors } from '../../../../shared/utils/api-response.util';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { toLocalDay, toUtcDay } from '../../pages/quote-form/quotation-draft';
import { ProjectScopeApiService } from '../../services/project-scope-api.service';
import { TemplateApiService } from '../../services/template-api.service';

export interface ScopeForm {
  id?: number;
  name: string;
  description: string;
  /** New scopes only: copy the stages of this template. */
  templateId: number | null;
  /** Template stages left out of the new scope. */
  excluded: number[];
  responsibleUserId: number | null;
  amount: number | null;
  startDate: Date | null;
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

const EMPTY_SCOPE: ScopeForm = {
  name: '', description: '', templateId: null, excluded: [], responsibleUserId: null, amount: null, startDate: null,
};

/** Messages by field, from the form checks or from the server. */
export type FieldErrors = Record<string, string[]>;

const byOrder = (a: ProjectScopeStepDto, b: ProjectScopeStepDto) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0);

/** Steps in display order, each scope with the first step not completed marked as current. */
export function sortScopes(scopes: ProjectScopeDto[]): ProjectScopeDto[] {
  return scopes.map((scope) => new ProjectScopeDto({ ...scope, steps: [...(scope.steps ?? [])].sort(byOrder) }));
}

export function currentStepId(scope: ProjectScopeDto): number | undefined {
  return (scope.steps ?? []).find((step) => step.status !== ProjectScopeStepStatus.Completed)?.id;
}

/** `templateSteps`: the stages of the picked template. */
export function validateScope(form: ScopeForm, templateSteps: readonly TemplateStepDto[] = []): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.name.trim()) errors['name'] = ['office.projectScopes.errors.name'];
  if (!form.id && form.templateId) {
    if (templateSteps.length && templateSteps.every((step) => form.excluded.includes(step.id!))) {
      errors['excludedstepids'] = ['office.projectScopes.errors.stages'];
    }
    if (form.amount != null && form.amount < 0) errors['amount'] = ['office.projectScopes.errors.amount'];
  }
  return errors;
}

/** Stages before this one that are not completed. */
export function openStepsBefore(scope: ProjectScopeDto | undefined, stepId: number): ProjectScopeStepDto[] {
  const steps = [...(scope?.steps ?? [])].sort(byOrder);
  return steps.slice(0, Math.max(0, steps.findIndex((step) => step.id === stepId)))
    .filter((step) => step.status !== ProjectScopeStepStatus.Completed);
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
    CdkDrag, CdkDragHandle, CdkDropList, FormsModule, RouterLink, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule,
    SelectModule, SkeletonModule, TextareaModule, LoadErrorComponent, BusinessDatePipe, MoneyPipe,
  ],
  templateUrl: './project-scopes.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './project-scopes.component.scss',
})
export class ProjectScopesComponent {
  private readonly api = inject(ProjectScopeApiService);
  private readonly templatesApi = inject(TemplateApiService);
  private readonly lookups = inject(LookupService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);

  readonly projectId = input.required<number>();
  /** The scopes after every change, so the page header can follow the current step. */
  readonly scopesChange = output<ProjectScopeDto[]>();
  readonly stageSaved = output<void>();

  protected readonly statusOptions = injectEnumOptions('projectScopeStepStatus');
  protected readonly scopes = signal<ProjectScopeDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  /** Steps whose status is being saved. */
  protected readonly savingStatus = signal<ReadonlySet<number>>(new Set());

  /** Scopes whose stages are being put in a new order. */
  protected readonly reordering = signal<ReadonlySet<number>>(new Set());

  protected readonly scopeForm = signal<ScopeForm | null>(null);
  protected readonly stepForm = signal<StepForm | null>(null);
  protected readonly errors = signal<FieldErrors>({});
  protected readonly saving = signal(false);

  // The template and user lists are read the first time a new scope is opened.
  private readonly addingScope = signal(false);
  protected readonly templates = rxResource({
    params: () => this.addingScope() || undefined,
    stream: () => this.templatesApi.list(),
  });
  private readonly users = rxResource({
    params: () => this.addingScope() || undefined,
    stream: () => this.lookups.users(),
  });
  protected readonly templateOptions = computed(() => (resourceValue(this.templates) ?? [])
    .filter((template) => template.id != null)
    .map((template) => ({ value: template.id!, label: template.title?.trim() || `#${template.id}` })));
  protected readonly userOptions = computed(() => (resourceValue(this.users) ?? [])
    .filter((user) => user.id != null && user.isActive !== false)
    .map((user) => ({ value: user.id!, label: user.fullName?.trim() || user.email || `#${user.id}` })));
  /** Stages of the picked template, in order. */
  protected readonly templateSteps = computed(() => {
    const id = this.scopeForm()?.templateId;
    const template = id ? (resourceValue(this.templates) ?? []).find((item) => item.id === id) : undefined;
    return [...(template?.templateSteps ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  });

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
    this.addingScope.set(true);
    if (this.templates.error()) this.templates.reload();
    this.scopeForm.set({ ...EMPTY_SCOPE });
  }

  protected editScope(scope: ProjectScopeDto): void {
    this.errors.set({});
    this.scopeForm.set({ ...EMPTY_SCOPE, id: scope.id, name: scope.name ?? '', description: scope.description ?? '' });
  }

  protected closeScope(): void {
    if (!this.saving()) this.scopeForm.set(null);
  }

  protected saveScope(): void {
    const form = this.scopeForm();
    if (!form || this.saving()) return;
    const errors = validateScope(form, this.templateSteps());
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    if (!form.id && form.templateId) {
      this.createFromTemplate(form);
      return;
    }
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

  private createFromTemplate(form: ScopeForm): void {
    const steps = this.templateSteps().map((step) => step.id!);
    const command = new CreateProjectScopeFromTemplateCommand({
      projectId: this.projectId(),
      templateId: form.templateId!,
      name: form.name.trim(),
      responsibleUserId: form.responsibleUserId ?? undefined,
      amount: form.amount ?? undefined,
      // The client writes this one as the local calendar day.
      startDate: form.startDate ?? undefined,
      excludedStepIds: form.excluded.filter((id) => steps.includes(id)),
    });
    this.api.createFromTemplate(command).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        this.scopeForm.set(null);
        this.setScopes(sortScopes([...this.scopes(), saved]));
      },
      error: (error) => this.errors.set(readFieldErrors(error)),
    });
  }

  /** The template's title is the first suggestion for the name. */
  protected pickTemplate(templateId: number | null): void {
    const form = this.scopeForm();
    if (!form) return;
    const label = (id: number | null) => this.templateOptions().find((option) => option.value === id)?.label ?? '';
    const untouched = !form.name.trim() || form.name === label(form.templateId);
    this.errors.set({});
    this.scopeForm.set({ ...form, templateId, excluded: [], name: untouched ? label(templateId) : form.name });
  }

  protected toggleTemplateStep(id: number, included: boolean): void {
    const form = this.scopeForm();
    if (!form) return;
    this.patchScope({ excluded: included ? form.excluded.filter((item) => item !== id) : [...form.excluded, id] });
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
      dateFrom: toLocalDay(step.dateFrom),
      dateTo: toLocalDay(step.dateTo),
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
    const dates = changed.includes('datefrom') || changed.includes('dateto');
    // The order of the dates is shown on the end date, as soon as both are picked.
    if (dates) changed.push('dateto');
    const errors = Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field)));
    const next = this.stepForm()!;
    // While the year is being typed the date is valid but far in the past.
    if (dates && next.dateFrom && next.dateTo && next.dateTo.getFullYear() >= 1000) {
      const order = validateStep(next)['dateto'];
      if (order) errors['dateto'] = order;
    }
    this.errors.set(errors);
  }

  protected patchScope(patch: Partial<ScopeForm>): void {
    const form = this.scopeForm();
    if (!form) return;
    this.scopeForm.set({ ...form, ...patch });
    const changed = Object.keys(patch).map((key) => key === 'excluded' ? 'excludedstepids' : key.toLowerCase());
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field))));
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
    const earlier = this.isCompleting(form) ? this.earlierOpen(form.scopeId, form.id!) : [];
    if (!earlier.length) {
      this.submitStep(form);
      return;
    }
    this.confirmSkipping(form.name, earlier).then((confirmed) => {
      if (confirmed && this.stepForm() === form) this.submitStep(form);
    });
  }

  private submitStep(form: StepForm): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.sendStep(form).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.stepForm.set(null);
        this.stageSaved.emit();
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
    this.replaceStep(new ProjectScopeStepDto({ ...step, status }));
    this.savingStatus.set(new Set([...this.savingStatus(), step.id]));
    const earlier = status === ProjectScopeStepStatus.Completed ? this.earlierOpen(step.projectScopeId!, step.id) : [];
    if (!earlier.length) {
      this.sendStatus(step, status);
      return;
    }
    this.confirmSkipping(step.name ?? '', earlier).then((confirmed) => {
      if (confirmed) {
        this.sendStatus(step, status);
        return;
      }
      this.statusSaved(step.id!);
      this.replaceStep(step);
    });
  }

  private sendStatus(step: ProjectScopeStepDto, status: ProjectScopeStepStatus): void {
    const form: StepForm = {
      id: step.id!, scopeId: step.projectScopeId!, name: step.name ?? '', status, displayOrder: step.displayOrder ?? 1,
      dateFrom: toLocalDay(step.dateFrom), dateTo: toLocalDay(step.dateTo),
    };
    const request = status === ProjectScopeStepStatus.Completed ? this.api.completeStep(step.id!) : this.api.saveStep(this.stepCommand(form));
    request.subscribe({
      next: () => {
        this.statusSaved(step.id!);
        this.stageSaved.emit();
        // The server may start the next stage. With another change still running, the last one reads the stages.
        if (!this.savingStatus().size) this.reloadSteps(step.projectScopeId!);
      },
      error: () => {
        this.statusSaved(step.id!);
        this.replaceStep(step);
        // The change may have been saved even though the reply was lost.
        this.reloadSteps(step.projectScopeId!);
      },
    });
  }

  private statusSaved(stepId: number): void {
    const next = new Set(this.savingStatus());
    next.delete(stepId);
    this.savingStatus.set(next);
  }

  private earlierOpen(scopeId: number, stepId: number): ProjectScopeStepDto[] {
    return openStepsBefore(this.scopes().find((scope) => scope.id === scopeId), stepId);
  }

  /** Completing a stage makes its claim due, so ask first when earlier stages are still open. */
  private confirmSkipping(name: string, earlier: ProjectScopeStepDto[]): Promise<boolean> {
    return this.confirm.irreversible({
      title: this.translate.instant('office.projectScopes.skipTitle'),
      message: this.translate.instant('office.projectScopes.skipMessage', {
        name, steps: earlier.map((step) => step.name || `#${step.id}`).join(this.translate.instant('office.projectScopes.listSeparator')),
      }),
      acceptLabel: this.translate.instant('office.projectScopes.skipConfirm'),
    });
  }

  protected drop(scope: ProjectScopeDto, event: CdkDragDrop<unknown>): void {
    this.moveStep(scope, event.previousIndex, event.currentIndex);
  }

  /** Shows the new order at once and puts the old one back if the server refuses. */
  protected moveStep(scope: ProjectScopeDto, from: number, to: number): void {
    const previous = scope.steps ?? [];
    const id = scope.id!;
    if (from === to || to < 0 || to >= previous.length || this.reordering().has(id)) return;
    const steps = [...previous];
    moveItemInArray(steps, from, to);
    this.setSteps(id, steps.map((step, index) => new ProjectScopeStepDto({ ...step, displayOrder: index + 1 })));
    this.reordering.set(new Set([...this.reordering(), id]));
    this.api.reorderSteps(id, steps.map((step) => step.id!)).pipe(finalize(() => {
      const next = new Set(this.reordering());
      next.delete(id);
      this.reordering.set(next);
    })).subscribe({
      error: () => {
        this.setSteps(id, previous);
        // The list may have changed on the server since it was read.
        this.reloadSteps(id);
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

  private savedStep(id: number | undefined): ProjectScopeStepDto | undefined {
    return this.scopes().flatMap((scope) => scope.steps ?? []).find((step) => step.id === id);
  }

  private isCompleting(form: StepForm): boolean {
    return !!form.id && form.status === ProjectScopeStepStatus.Completed
      && this.savedStep(form.id)?.status !== ProjectScopeStepStatus.Completed;
  }

  /** Completing an open stage takes two requests: its details with the old status, then the completion. */
  private sendStep(form: StepForm): Observable<ProjectScopeStepDto> {
    const saved = this.savedStep(form.id);
    if (!this.isCompleting(form)) return this.api.saveStep(this.stepCommand(form));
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
      next: (steps) => this.setSteps(scopeId, [...steps].sort(byOrder)),
      error: () => undefined,
    });
  }

  private setSteps(scopeId: number, steps: ProjectScopeStepDto[]): void {
    this.setScopes(this.scopes().map((scope) => scope.id === scopeId ? new ProjectScopeDto({ ...scope, steps }) : scope));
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
