import { Component, computed, effect, inject, input, output, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { finalize, map } from 'rxjs';

import {
  EngineeringType,
  LookupDto,
  ProjectScopeStepTaskStatus,
  ProjectScopeStepSubTaskDto,
  ProjectScopeStepTaskDto,
  ProjectStatusSubTask,
  Responsibility,
  SaveProjectScopeStepSubTaskCommand,
  SaveProjectScopeStepTaskCommand,
  UserDto,
} from '../../../../../nswag/api-client';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { EnumLabelPipe, injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { readFieldErrors } from '../../../../shared/utils/api-response.util';
import { BOARD_COLUMNS, realDate, TASK_PRIORITIES } from '../../pages/stage-board/stage-board';
import { toLocalDay, toUtcDay } from '../../pages/quote-form/quotation-draft';
import { StageTaskApiService } from '../../services/stage-task-api.service';

/** An existing task to edit, or a new one with the column and title picked on the board. */
export type TaskDialogInput =
  | { task: ProjectScopeStepTaskDto }
  | { task?: undefined; status: ProjectScopeStepTaskStatus; title: string; stageDateFrom?: Date; stageDateTo?: Date };

export interface TaskForm {
  id?: number;
  title: string;
  description: string;
  assignTo: number | null;
  startDate: Date | null;
  endDate: Date | null;
  priority: number | null;
  taskPoint: number | null;
  responsibility: Responsibility | null;
  engineeringType: EngineeringType | null;
  taskTypeId: number | null;
  status: ProjectScopeStepTaskStatus;
  cost: number | null;
  completedAt: Date | null;
}

export interface SubtaskForm {
  id?: number;
  title: string;
  startDate: Date | null;
  endDate: Date | null;
  status: ProjectStatusSubTask;
  cost: number | null;
  qty: number | null;
}

export type FieldErrors = Record<string, string[]>;

const day = (value: Date | undefined | null): Date | null => toLocalDay(realDate(value));
const after = (end: Date | null, start: Date | null) => !!end && !!start && toUtcDay(end)! < toUtcDay(start)!;

export function taskForm(input: TaskDialogInput): TaskForm {
  const task = input.task;
  if (!task) {
    return {
      title: input.title, description: '', assignTo: null, startDate: day(input.stageDateFrom), endDate: day(input.stageDateTo),
      priority: 2, taskPoint: null, responsibility: Responsibility.Internal, engineeringType: null, taskTypeId: null,
      status: input.status, cost: null, completedAt: null,
    };
  }
  return {
    id: task.id, title: task.title ?? '', description: task.description ?? '', assignTo: task.assignTo ?? null,
    startDate: day(task.startDate), endDate: day(task.endDate), priority: task.priority ?? null, taskPoint: task.taskPoint ?? null,
    responsibility: task.responsibility ?? null, engineeringType: task.engineeringType ?? null, taskTypeId: task.taskTypeId || null,
    status: task.status ?? ProjectScopeStepTaskStatus.Todo, cost: task.cost ?? null, completedAt: day(task.completedAt),
  };
}

export function validateTask(form: TaskForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.title.trim()) errors['title'] = ['office.stageBoard.errors.title'];
  if (!form.taskTypeId) errors['tasktypeid'] = ['office.stageBoard.errors.taskType'];
  if (!form.engineeringType) errors['engineeringtype'] = ['office.stageBoard.errors.engineeringType'];
  if (!form.responsibility) errors['responsibility'] = ['office.stageBoard.errors.responsibility'];
  if (!form.startDate) errors['startdate'] = ['office.stageBoard.errors.startDate'];
  if (!form.endDate) errors['enddate'] = ['office.stageBoard.errors.endDate'];
  if (after(form.endDate, form.startDate)) errors['enddate'] = ['office.stageBoard.errors.dateOrder'];
  if (form.cost != null && form.cost <= 0) errors['cost'] = ['office.stageBoard.errors.cost'];
  if (form.taskPoint != null && (!Number.isInteger(form.taskPoint) || form.taskPoint < 0)) errors['taskpoint'] = ['office.stageBoard.errors.points'];
  return errors;
}

export function validateSubtask(form: SubtaskForm): FieldErrors {
  const errors: FieldErrors = {};
  if (!form.title.trim()) errors['title'] = ['office.stageBoard.errors.title'];
  if (!form.startDate) errors['startdate'] = ['office.stageBoard.errors.startDate'];
  if (after(form.endDate, form.startDate)) errors['enddate'] = ['office.stageBoard.errors.dateOrder'];
  if (form.cost != null && form.cost < 0) errors['cost'] = ['office.stageBoard.errors.subCost'];
  if (form.qty != null && form.qty < 0) errors['qty'] = ['office.stageBoard.errors.qty'];
  return errors;
}

/** Moving to completed stamps completedAt with now when it is empty, like a move on the board. */
export function taskCommand(form: TaskForm, stageId: number, now = new Date()): SaveProjectScopeStepTaskCommand {
  const completedAt = form.completedAt
    ? toUtcDay(form.completedAt)
    : form.status === ProjectScopeStepTaskStatus.Done ? now : undefined;
  return new SaveProjectScopeStepTaskCommand({
    id: form.id, title: form.title.trim(), description: form.description.trim() || undefined, assignTo: form.assignTo ?? undefined,
    startDate: toUtcDay(form.startDate)!, endDate: toUtcDay(form.endDate)!, priority: form.priority ?? undefined,
    taskPoint: form.taskPoint ?? undefined, responsibility: form.responsibility!, status: form.status, projectScopeStepId: stageId,
    taskTypeId: form.taskTypeId!, engineeringType: form.engineeringType!, cost: form.cost ?? undefined, completedAt,
  });
}

/** Full task dialog with its sub-tasks (ICON-50). */
@Component({
  selector: 'app-stage-task-dialog',
  standalone: true,
  imports: [
    FormsModule, TranslatePipe, ButtonModule, DatePickerModule, DialogModule, InputNumberModule, InputTextModule, SelectModule,
    SkeletonModule, TextareaModule, BusinessDatePipe, EnumLabelPipe, MoneyPipe,
  ],
  templateUrl: './stage-task-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './stage-task-dialog.component.scss',
})
export class StageTaskDialogComponent {
  private readonly api = inject(StageTaskApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);

  readonly input = input.required<TaskDialogInput>();
  readonly stageId = input.required<number>();
  readonly users = input<UserDto[]>([]);
  readonly taskTypes = input<LookupDto[]>([]);
  /** The task as saved; the dialog stays open so sub-tasks can be added to a new task. */
  readonly saved = output<ProjectScopeStepTaskDto>();
  readonly deleted = output<number>();
  readonly closed = output<void>();

  protected readonly statusOptions = toSignal(
    this.translate.stream(BOARD_COLUMNS.map((column) => column.labelKey)).pipe(
      map((labels: Record<string, string>) => BOARD_COLUMNS.map(({ status, labelKey }) => ({
        value: status,
        label: labels[labelKey],
      }))),
    ),
    { initialValue: [] },
  );
  protected readonly subStatusOptions = injectEnumOptions('projectStatusSubTask');
  protected readonly responsibilityOptions = injectEnumOptions('responsibility');
  protected readonly engineeringOptions = injectEnumOptions('engineeringType');
  protected readonly priorityOptions = computed(() => TASK_PRIORITIES.map((value) => ({
    value, label: this.translate.instant(`office.stageBoard.priorities.${value}`),
  })));
  protected readonly userOptions = computed(() => this.users().map((user) => ({ value: user.id, label: user.fullName || user.email })));

  protected readonly form = signal<TaskForm>(taskForm({ status: ProjectScopeStepTaskStatus.Todo, title: '' }));
  protected readonly errors = signal<FieldErrors>({});
  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);

  protected readonly subtasks = signal<ProjectScopeStepSubTaskDto[]>([]);
  protected readonly subtasksLoading = signal(false);
  protected readonly subtasksFailed = signal(false);
  protected readonly subForm = signal<SubtaskForm | null>(null);
  protected readonly subErrors = signal<FieldErrors>({});
  protected readonly subSaving = signal(false);
  protected readonly subtaskCost = computed(() => this.subtasks().reduce((sum, sub) => sum + (sub.cost ?? 0), 0));

  constructor() {
    effect(() => {
      const value = this.input();
      untracked(() => {
        this.form.set(taskForm(value));
        this.errors.set({});
        const id = value.task?.id;
        // A task just created keeps the same dialog: only load sub-tasks once per task.
        if (id && id !== this.loadedFor) this.loadSubtasks(id);
      });
    });
  }

  private loadedFor?: number;

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  protected subFieldErrors(field: string): string[] {
    return this.subErrors()[field] ?? [];
  }

  protected patch(patch: Partial<TaskForm>): void {
    this.form.set({ ...this.form(), ...patch });
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field))));
  }

  protected close(): void {
    if (!this.saving() && !this.subSaving()) this.closed.emit();
  }

  protected save(): void {
    const form = this.form();
    if (this.saving()) return;
    const errors = validateTask(form);
    this.errors.set(errors);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    this.api.saveTask(taskCommand(form, this.stageId())).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (task) => {
        this.loadedFor = task.id;
        if (!form.id) this.subtasks.set([]);
        this.saved.emit(task);
      },
      error: (error) => this.errors.set(readFieldErrors(error)),
    });
  }

  protected async remove(): Promise<void> {
    const form = this.form();
    if (!form.id || this.deleting()) return;
    const count = this.subtasks().length;
    const confirmed = count
      ? await this.confirm.irreversible({
        title: this.translate.instant('office.stageBoard.deleteTaskTitle'),
        message: this.translate.instant('office.stageBoard.deleteTaskMessage', { name: form.title, count }),
        acceptLabel: this.translate.instant('common.delete'),
      })
      : await this.confirm.delete(form.title);
    if (!confirmed) return;
    this.deleting.set(true);
    this.api.deleteTask(form.id).pipe(finalize(() => this.deleting.set(false))).subscribe({
      next: () => this.deleted.emit(form.id!),
      error: () => undefined,
    });
  }

  // ─── Sub-tasks ───────────────────────────────────────────────────────

  protected loadSubtasks(taskId = this.form().id): void {
    if (!taskId) return;
    this.loadedFor = taskId;
    this.subtasksLoading.set(true);
    this.subtasksFailed.set(false);
    this.api.subtasksOf(taskId).pipe(finalize(() => this.subtasksLoading.set(false))).subscribe({
      next: (subtasks) => this.subtasks.set(subtasks),
      error: () => this.subtasksFailed.set(true),
    });
  }

  protected newSubtask(): void {
    const form = this.form();
    this.subErrors.set({});
    this.subForm.set({
      title: '', startDate: form.startDate, endDate: form.endDate, status: ProjectStatusSubTask.InProgress, cost: null, qty: null,
    });
  }

  protected editSubtask(sub: ProjectScopeStepSubTaskDto): void {
    this.subErrors.set({});
    this.subForm.set({
      id: sub.id, title: sub.title ?? '', startDate: day(sub.startDate), endDate: day(sub.endDate),
      status: sub.status ?? ProjectStatusSubTask.InProgress, cost: sub.cost ?? null, qty: sub.qty ?? null,
    });
  }

  protected patchSub(patch: Partial<SubtaskForm>): void {
    const form = this.subForm();
    if (!form) return;
    this.subForm.set({ ...form, ...patch });
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    this.subErrors.set(Object.fromEntries(Object.entries(this.subErrors()).filter(([field]) => !changed.includes(field))));
  }

  protected cancelSub(): void {
    if (!this.subSaving()) this.subForm.set(null);
  }

  protected saveSubtask(): void {
    const form = this.subForm();
    const taskId = this.form().id;
    if (!form || !taskId || this.subSaving()) return;
    const errors = validateSubtask(form);
    this.subErrors.set(errors);
    if (Object.keys(errors).length) return;
    this.subSaving.set(true);
    const command = new SaveProjectScopeStepSubTaskCommand({
      id: form.id, title: form.title.trim(), startDate: toUtcDay(form.startDate)!, endDate: toUtcDay(form.endDate),
      status: form.status, cost: form.cost ?? undefined, qty: form.qty ?? undefined, projectScopeStepTaskId: taskId,
    });
    this.api.saveSubtask(command).pipe(finalize(() => this.subSaving.set(false))).subscribe({
      next: (saved) => {
        this.subForm.set(null);
        this.subtasks.set(form.id
          ? this.subtasks().map((sub) => (sub.id === saved.id ? saved : sub))
          : [...this.subtasks(), saved]);
      },
      error: (error) => this.subErrors.set(readFieldErrors(error)),
    });
  }

  protected async deleteSubtask(sub: ProjectScopeStepSubTaskDto): Promise<void> {
    if (!sub.id || !(await this.confirm.delete(sub.title ?? ''))) return;
    this.api.deleteSubtask(sub.id).subscribe({
      next: () => this.subtasks.set(this.subtasks().filter((item) => item.id !== sub.id)),
      error: () => undefined,
    });
  }
}
