import { ProjectScopeStepTaskStatus, ProjectScopeStepTaskDto } from '../../../../../nswag/api-client';
import { BOARD_COLUMNS, BoardColumn, groupTasks, neighbourStatus, realDate, totalCost } from './stage-board';

describe('stage board helpers', () => {
  const task = (id: number, status?: string, cost?: number) => ProjectScopeStepTaskDto.fromJS({ id, title: `T${id}`, status, cost });

  it('puts each task in its status column and unknown statuses in the first column', () => {
    const groups = groupTasks([task(1, 'inProgress'), task(2, 'done'), task(3, 'todo'), task(4, 'waiting'), task(5)]);
    expect(groups['todo'].map((t) => t.id)).toEqual([3, 4, 5]);
    expect(groups['inProgress'].map((t) => t.id)).toEqual([1]);
    expect(groups['done'].map((t) => t.id)).toEqual([2]);
  });

  it('builds the columns from configuration', () => {
    const columns: BoardColumn[] = [{ status: ProjectScopeStepTaskStatus.Done, labelKey: 'x', icon: '' }];
    expect(Object.keys(groupTasks([task(1, 'todo')], columns))).toEqual(['done']);
  });

  it('adds up the task costs', () => {
    expect(totalCost([task(1, 'todo', 100.5), task(2, 'done'), task(3, 'inProgress', 49.5)])).toBe(150);
    expect(totalCost([])).toBe(0);
  });

  it('finds the next and previous column', () => {
    expect(neighbourStatus(ProjectScopeStepTaskStatus.Todo, 1)).toBe(ProjectScopeStepTaskStatus.InProgress);
    expect(neighbourStatus(ProjectScopeStepTaskStatus.Todo, -1)).toBeUndefined();
    expect(neighbourStatus(ProjectScopeStepTaskStatus.Done, 1)).toBeUndefined();
    expect(neighbourStatus(ProjectScopeStepTaskStatus.Done, -1)).toBe(ProjectScopeStepTaskStatus.InProgress);
    expect(BOARD_COLUMNS.length).toBe(3);
  });

  it('treats 0001-01-01 as no date', () => {
    expect(realDate(new Date('0001-01-01T00:00:00Z'))).toBeUndefined();
    expect(realDate(new Date('2026-12-20T00:00:00Z'))).toEqual(new Date('2026-12-20T00:00:00Z'));
  });
});
