import {
  ProjectScopeStepTaskStatus,
  ProjectScopeStepTaskDto,
} from '../../../../../nswag/api-client';

/** One board column. Adding a column (e.g. "Waiting for official authority") is one more entry here once the backend has the status. */
export interface BoardColumn {
  status: ProjectScopeStepTaskStatus;
  labelKey: string;
  icon: string;
}

export const BOARD_COLUMNS: readonly BoardColumn[] = [
  { status: ProjectScopeStepTaskStatus.Todo, labelKey: 'office.stageBoard.columns.notStarted', icon: 'pi pi-circle' },
  { status: ProjectScopeStepTaskStatus.InProgress, labelKey: 'office.stageBoard.columns.inProgress', icon: 'pi pi-spinner' },
  { status: ProjectScopeStepTaskStatus.Done, labelKey: 'office.stageBoard.columns.completed', icon: 'pi pi-check-circle' },
];

/** Priority is a plain number on the API; the board shows these three. */
export const TASK_PRIORITIES = [1, 2, 3] as const;

/** Tasks by column status. A task whose status has no column goes to the first column, so it is never lost. */
export function groupTasks(
  tasks: readonly ProjectScopeStepTaskDto[],
  columns: readonly BoardColumn[] = BOARD_COLUMNS,
): Record<string, ProjectScopeStepTaskDto[]> {
  const groups: Record<string, ProjectScopeStepTaskDto[]> = Object.fromEntries(columns.map((column) => [column.status, []]));
  for (const task of tasks) {
    const key = task.status && task.status in groups ? task.status : columns[0].status;
    groups[key].push(task);
  }
  return groups;
}

export function totalCost(tasks: readonly ProjectScopeStepTaskDto[]): number {
  return tasks.reduce((sum, task) => sum + (task.cost ?? 0), 0);
}

/** The column before or after a status, or undefined at either end. */
export function neighbourStatus(
  status: ProjectScopeStepTaskStatus | undefined,
  step: -1 | 1,
  columns: readonly BoardColumn[] = BOARD_COLUMNS,
): ProjectScopeStepTaskStatus | undefined {
  const index = columns.findIndex((column) => column.status === status);
  return columns[(index < 0 ? 0 : index) + step]?.status;
}

/** The backend sends 0001-01-01 for a date that was never set. */
export function realDate(value: Date | undefined | null): Date | undefined {
  return value && Number.isFinite(value.getTime()) && value.getUTCFullYear() >= 1900 ? value : undefined;
}
