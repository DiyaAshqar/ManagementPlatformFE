import { ProjectScopeStepStatus, ProjectScopeStepTaskDto } from '../../../../../nswag/api-client';
import { BOARD_COLUMNS, BoardColumn, groupTasks, moveCommand, neighbourStatus, realDate, totalCost } from './stage-board';

describe('stage board helpers', () => {
  const task = (id: number, status?: string, cost?: number) => ProjectScopeStepTaskDto.fromJS({ id, title: `T${id}`, status, cost });

  it('puts each task in its status column and unknown statuses in the first column', () => {
    const groups = groupTasks([task(1, 'inProgress'), task(2, 'completed'), task(3, 'notStarted'), task(4, 'waiting'), task(5)]);
    expect(groups['notStarted'].map((t) => t.id)).toEqual([3, 4, 5]);
    expect(groups['inProgress'].map((t) => t.id)).toEqual([1]);
    expect(groups['completed'].map((t) => t.id)).toEqual([2]);
  });

  it('builds the columns from configuration', () => {
    const columns: BoardColumn[] = [{ status: ProjectScopeStepStatus.Completed, labelKey: 'x', icon: '' }];
    expect(Object.keys(groupTasks([task(1, 'notStarted')], columns))).toEqual(['completed']);
  });

  it('adds up the task costs', () => {
    expect(totalCost([task(1, 'notStarted', 100.5), task(2, 'completed'), task(3, 'inProgress', 49.5)])).toBe(150);
    expect(totalCost([])).toBe(0);
  });

  it('finds the next and previous column', () => {
    expect(neighbourStatus(ProjectScopeStepStatus.NotStarted, 1)).toBe(ProjectScopeStepStatus.InProgress);
    expect(neighbourStatus(ProjectScopeStepStatus.NotStarted, -1)).toBeUndefined();
    expect(neighbourStatus(ProjectScopeStepStatus.Completed, 1)).toBeUndefined();
    expect(neighbourStatus(ProjectScopeStepStatus.Completed, -1)).toBe(ProjectScopeStepStatus.InProgress);
    expect(BOARD_COLUMNS.length).toBe(3);
  });

  it('sends the whole task with the new status and stamps completedAt once', () => {
    const now = new Date('2026-12-20T10:00:00Z');
    const original = ProjectScopeStepTaskDto.fromJS({ id: 1, title: 'A', status: 'notStarted', cost: 5, taskTypeId: 8, engineeringType: 'civil' });
    const done = moveCommand(original, ProjectScopeStepStatus.Completed, now).toJSON();
    expect(done).toEqual(jasmine.objectContaining({ id: 1, title: 'A', status: 'completed', cost: 5, taskTypeId: 8, completedAt: now.toISOString() }));

    const already = ProjectScopeStepTaskDto.fromJS({ id: 1, status: 'inProgress', completedAt: '2026-12-01T00:00:00Z' });
    expect(moveCommand(already, ProjectScopeStepStatus.Completed, now).toJSON()['completedAt']).toBe('2026-12-01T00:00:00.000Z');
    expect(moveCommand(original, ProjectScopeStepStatus.InProgress, now).completedAt).toBeUndefined();
  });

  it('treats 0001-01-01 as no date', () => {
    expect(realDate(new Date('0001-01-01T00:00:00Z'))).toBeUndefined();
    expect(realDate(new Date('2026-12-20T00:00:00Z'))).toEqual(new Date('2026-12-20T00:00:00Z'));
  });
});
