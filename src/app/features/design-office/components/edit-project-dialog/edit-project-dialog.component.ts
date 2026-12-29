import { Component, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TextareaModule } from 'primeng/textarea';
import { catchError, finalize, switchMap, throwError } from 'rxjs';

import { CreateProjectCommand, GetProjectDto, ProjectStatus, ProjectType } from '../../../../../nswag/api-client';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { ApiResponseError, readErrorMessage, readFieldErrors } from '../../../../shared/utils/api-response.util';
import { toLocalDay, toUtcDay } from '../../pages/quote-form/quotation-draft';
import { OfficeProjectApiService } from '../../services/office-project-api.service';

export interface ProjectForm {
  title: string;
  description: string;
  clientId: number | null;
  managerId: number | null;
  status: ProjectStatus;
  startDate: Date | null;
  endDate: Date | null;
  budget: number | null;
}

export type FieldErrors = Record<string, string[]>;

export function projectForm(project: GetProjectDto): ProjectForm {
  return {
    title: project.title ?? '',
    description: project.description ?? '',
    clientId: project.clientId ?? null,
    managerId: project.managerId ?? null,
    status: project.status ?? ProjectStatus.ToDO,
    startDate: toLocalDay(project.startDate),
    endDate: toLocalDay(project.endDate),
    budget: project.budget ?? null,
  };
}

/** The backend saves whatever it gets (empty title, negative budget, end before start), so every check is here. */
export function validateProject(form: ProjectForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.title.trim()) errors['title'] = ['office.projectEdit.errors.title'];
  if (!form.clientId) errors['clientid'] = ['office.projectEdit.errors.client'];
  if (!form.startDate) errors['startdate'] = ['office.projectEdit.errors.startDate'];
  if (form.startDate && form.endDate && toUtcDay(form.endDate)! < toUtcDay(form.startDate)!) {
    errors['enddate'] = ['office.projectEdit.errors.dateOrder'];
  }
  if (form.budget == null || form.budget < 0) errors['budget'] = ['office.projectEdit.errors.budget'];
  return errors;
}

/** Keeps the saved moment when the day did not change: a converted project starts at a time, not at midnight. */
function dayOrSaved(day: Date | null, saved: Date | undefined): Date | undefined {
  return day && toLocalDay(saved)?.getTime() === day.getTime() ? saved : toUtcDay(day);
}

/**
 * The save replaces every plain field, so the ones the form does not show are sent back as they are.
 * Scopes are left out on purpose: the backend then keeps them, with their stages.
 */
export function projectCommand(form: ProjectForm, saved: GetProjectDto): CreateProjectCommand {
  return new CreateProjectCommand({
    id: saved.id!,
    title: form.title.trim(),
    description: form.description.trim() || undefined,
    clientId: form.clientId ?? undefined,
    // Null removes the manager; a missing value keeps the saved one.
    managerId: form.managerId as number | undefined,
    status: form.status,
    startDate: dayOrSaved(form.startDate, saved.startDate),
    endDate: dayOrSaved(form.endDate, saved.endDate),
    budget: form.budget ?? 0,
    projectType: saved.projectType ?? ProjectType.Consultation,
    agreementId: saved.agreementId,
    quotationId: saved.quotationId,
    landInformationId: saved.landInformationId,
  });
}

/** Edit the header data of a consultation project (ICON-48). */
@Component({
  selector: 'app-edit-project-dialog',
  standalone: true,
  imports: [
    FormsModule, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule, SelectModule, TextareaModule,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './edit-project-dialog.component.html',
})
export class EditProjectDialogComponent {
  private readonly api = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);
  private readonly translate = inject(TranslateService);

  readonly project = input.required<GetProjectDto>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  private readonly users = rxResource({ stream: () => this.lookups.users() });

  protected readonly statusOptions = injectEnumOptions('projectStatus');
  protected readonly clientOptions = computed(() => {
    const options = (resourceValue(this.clients) ?? [])
      .filter((client) => client.id != null)
      .map((client) => ({ value: client.id!, label: client.contactPerson?.trim() || `#${client.id}` }));
    // The project's own client stays selectable even when the list does not have it.
    const id = this.project().clientId;
    return id && !options.some((option) => option.value === id)
      ? [{ value: id, label: this.project().client?.trim() || `#${id}` }, ...options]
      : options;
  });
  protected readonly managerOptions = computed(() => {
    const options = (resourceValue(this.users) ?? [])
      .filter((user) => user.id != null && user.isActive !== false)
      .map((user) => ({ value: user.id!, label: user.fullName?.trim() || user.email || `#${user.id}` }));
    // The current manager stays selectable even when the user is no longer active.
    const id = this.project().managerId;
    return id && !options.some((option) => option.value === id)
      ? [{ value: id, label: this.project().manager?.trim() || `#${id}` }, ...options]
      : options;
  });

  /**
   * The server copies the budget into the contract value (ICON-84). For a project made from a quotation
   * that value belongs to the quotation and its claims, so it is not edited here.
   */
  protected readonly budgetLocked = computed(() => !!this.project().quotationId);

  protected readonly form = signal<ProjectForm>(projectForm(new GetProjectDto()));
  protected readonly errors = signal<FieldErrors>({});
  protected readonly message = signal<string | null>(null);
  protected readonly saving = signal(false);

  constructor() {
    effect(() => {
      const project = this.project();
      untracked(() => this.form.set(projectForm(project)));
    });
  }

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  protected patch(patch: Partial<ProjectForm>): void {
    this.form.set({ ...this.form(), ...patch });
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    // The order of the dates is checked on the end date.
    if (changed.includes('startdate')) changed.push('enddate');
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field))));
    this.message.set(null);
  }

  protected close(): void {
    if (!this.saving()) this.closed.emit();
  }

  protected save(): void {
    if (this.saving()) return;
    const form = this.form();
    const errors = validateProject(form);
    this.errors.set(errors);
    this.message.set(null);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    // Read the project again first: saving the id of a deleted project would create a new one.
    this.api.get(this.project().id!).pipe(
      // The backend answers an unknown id with `succeeded: false` and an English message.
      catchError((error) => throwError(() => error instanceof ApiResponseError
        ? new ApiResponseError(this.translate.instant('office.projectDetails.notFound'))
        : error)),
      switchMap((project) => this.api.update(projectCommand(form, project))),
      finalize(() => this.saving.set(false)),
    ).subscribe({
      next: () => this.saved.emit(),
      error: (error) => {
        this.errors.set(readFieldErrors(error));
        this.message.set(readErrorMessage(error));
      },
    });
  }
}
