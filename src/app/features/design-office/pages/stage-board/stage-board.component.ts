import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TooltipModule } from 'primeng/tooltip';
import { forkJoin } from 'rxjs';

import {
  ClaimDto,
  GetProjectDto,
  LookupType,
  ProjectScopeStepDto,
  ProjectScopeStepTaskStatus,
  ProjectScopeStepTaskDto,
} from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { CreateClaimDialogComponent } from '../../components/create-claim-dialog/create-claim-dialog.component';
import { StageTaskDialogComponent, TaskDialogInput } from '../../components/stage-task-dialog/stage-task-dialog.component';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { StageTaskApiService } from '../../services/stage-task-api.service';
import { BOARD_COLUMNS, BoardColumn, groupTasks, neighbourStatus, totalCost } from './stage-board';

/** Stage page (ICON-50): the stage header and a Kanban board of its tasks. */
@Component({
  selector: 'app-office-stage-board',
  standalone: true,
  imports: [
    DragDropModule, FormsModule, RouterLink, TranslatePipe, ButtonModule, InputTextModule, SelectModule, SkeletonModule,
    TooltipModule, CreateClaimDialogComponent, LoadErrorComponent, StatusBadgeComponent, StageTaskDialogComponent, BusinessDatePipe, EnumLabelPipe, MoneyPipe,
  ],
  templateUrl: './stage-board.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './stage-board.component.scss',
})
export class OfficeStageBoardComponent {
  private readonly api = inject(StageTaskApiService);
  private readonly projects = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);

  protected readonly columns: readonly BoardColumn[] = BOARD_COLUMNS;
  protected readonly projectId = signal(0);
  protected readonly stageId = signal(0);

  protected readonly project = signal<GetProjectDto | null>(null);
  protected readonly stage = signal<ProjectScopeStepDto | null>(null);
  protected readonly tasks = signal<ProjectScopeStepTaskDto[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadFailed = signal(false);
  protected readonly notFound = signal(false);
  /** Tasks whose move is being saved. */
  protected readonly moving = signal<ReadonlySet<number>>(new Set());

  protected readonly assignee = signal<number | null>(null);
  protected readonly quickTitles = signal<Partial<Record<string, string>>>({});
  protected readonly editing = signal<TaskDialogInput | null>(null);
  protected readonly creatingClaim = signal(false);
  private readonly router = inject(Router);

  private readonly usersResource = rxResource({ stream: () => this.lookups.users() });
  private readonly taskTypesResource = rxResource({ stream: () => this.lookups.get([LookupType.TaskType]) });
  protected readonly users = computed(() => resourceValue(this.usersResource) ?? []);
  protected readonly taskTypes = computed(() => resourceValue(this.taskTypesResource)?.[LookupType.TaskType] ?? []);

  protected readonly scopeName = computed(() => {
    const scopeId = this.stage()?.projectScopeId;
    return this.project()?.projectScopes?.find((scope) => scope.id === scopeId)?.name ?? '';
  });
  protected readonly total = computed(() => totalCost(this.tasks()));
  protected readonly visibleTasks = computed(() => {
    const assignee = this.assignee();
    return assignee == null ? this.tasks() : this.tasks().filter((task) => task.assignTo === assignee);
  });
  protected readonly board = computed(() => groupTasks(this.visibleTasks(), this.columns));
  /** Only people who have tasks on this stage. */
  protected readonly assigneeOptions = computed(() => {
    const ids = new Set(this.tasks().map((task) => task.assignTo).filter((id): id is number => id != null));
    return this.users().filter((user) => user.id != null && ids.has(user.id)).map((user) => ({ value: user.id!, label: this.userName(user.id) }));
  });

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.projectId.set(Number(params.get('id')));
      this.stageId.set(Number(params.get('stageId')));
      this.assignee.set(null);
      this.load();
    });
  }

  protected load(): void {
    const stageId = this.stageId();
    this.loading.set(true);
    this.loadFailed.set(false);
    this.notFound.set(false);
    // The project only gives the breadcrumb and the scope name: it loads on its own, so the breadcrumb works on a missing stage too.
    this.projects.get(this.projectId()).subscribe({ next: (project) => this.project.set(project), error: () => undefined });
    forkJoin({ stage: this.api.stage(stageId), tasks: this.api.tasksOf(stageId) }).subscribe({
      next: ({ stage, tasks }) => {
        this.stage.set(stage);
        this.tasks.set(tasks);
        this.loading.set(false);
      },
      error: (error) => {
        this.notFound.set(error instanceof ApiResponseError);
        this.loadFailed.set(!(error instanceof ApiResponseError));
        this.loading.set(false);
      },
    });
  }

  protected userName(id: number | undefined): string {
    if (id == null) return '';
    const user = this.users().find((candidate) => candidate.id === id);
    return user?.fullName || user?.email || `#${id}`;
  }

  protected initial(id: number | undefined): string {
    return this.userName(id).trim().charAt(0).toUpperCase() || '?';
  }

  protected taskTypeName(id: number | undefined): string {
    return this.taskTypes().find((type) => type.id === id)?.name ?? '';
  }

  protected previous(task: ProjectScopeStepTaskDto): ProjectScopeStepTaskStatus | undefined {
    return neighbourStatus(task.status, -1, this.columns);
  }

  protected next(task: ProjectScopeStepTaskDto): ProjectScopeStepTaskStatus | undefined {
    return neighbourStatus(task.status, 1, this.columns);
  }

  protected drop(event: CdkDragDrop<ProjectScopeStepTaskStatus, ProjectScopeStepTaskStatus, ProjectScopeStepTaskDto>): void {
    if (event.previousContainer !== event.container) this.move(event.item.data, event.container.data);
  }

  /** Shows the card in its new column at once and puts it back if the server refuses (the error toast comes from the interceptor). */
  protected move(task: ProjectScopeStepTaskDto, status: ProjectScopeStepTaskStatus | undefined): void {
    if (!task.id || !status || status === task.status || this.moving().has(task.id)) return;
    const completedAt = status === ProjectScopeStepTaskStatus.Done ? task.completedAt ?? new Date() : undefined;
    this.replace(new ProjectScopeStepTaskDto({ ...task, status, completedAt }));
    this.moving.set(new Set([...this.moving(), task.id]));
    const done = () => {
      const next = new Set(this.moving());
      next.delete(task.id!);
      this.moving.set(next);
    };
    this.api.moveTask(task.id, status).subscribe({
      next: (saved) => { this.replace(saved); done(); },
      error: () => { this.replace(task); done(); },
    });
  }

  protected setQuickTitle(status: string, title: string): void {
    this.quickTitles.set({ ...this.quickTitles(), [status]: title });
  }

  /** Quick add: the title typed in a column opens the full dialog in that column (the API needs a task type and an engineering type). */
  protected quickAdd(status: ProjectScopeStepTaskStatus): void {
    const title = (this.quickTitles()[status] ?? '').trim();
    if (!title) return;
    this.setQuickTitle(status, '');
    this.openNew(status, title);
  }

  protected openNew(status: ProjectScopeStepTaskStatus = this.columns[0].status, title = ''): void {
    const stage = this.stage();
    this.editing.set({ status, title, stageDateFrom: stage?.dateFrom, stageDateTo: stage?.dateTo });
  }

  protected openTask(task: ProjectScopeStepTaskDto): void {
    this.editing.set({ task });
  }

  protected onSaved(task: ProjectScopeStepTaskDto): void {
    if (this.tasks().some((existing) => existing.id === task.id)) this.replace(task);
    else this.tasks.set([...this.tasks(), task]);
    this.editing.set({ task });
  }

  protected onDeleted(taskId: number): void {
    this.tasks.set(this.tasks().filter((task) => task.id !== taskId));
    this.editing.set(null);
  }

  protected onClaimCreated(claim: ClaimDto): void {
    this.creatingClaim.set(false);
    this.router.navigate(['/office/claims', claim.id]);
  }

  private replace(task: ProjectScopeStepTaskDto): void {
    this.tasks.set(this.tasks().map((existing) => (existing.id === task.id ? task : existing)));
  }
}
