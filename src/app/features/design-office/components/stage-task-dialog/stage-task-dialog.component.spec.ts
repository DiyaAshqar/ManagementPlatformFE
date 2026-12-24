import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import {
  ProjectScopeStepStatus,
  ProjectScopeStepSubTaskDto,
  ProjectScopeStepTaskDto,
  ProjectStatusSubTask,
} from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { StageTaskApiService } from '../../services/stage-task-api.service';
import {
  StageTaskDialogComponent,
  SubtaskForm,
  TaskDialogInput,
  TaskForm,
  taskCommand,
  taskForm,
  validateSubtask,
  validateTask,
} from './stage-task-dialog.component';

interface DialogInternals {
  form(): TaskForm;
  errors(): Record<string, string[]>;
  patch(patch: Partial<TaskForm>): void;
  save(): void;
  remove(): Promise<void>;
  subtasks(): ProjectScopeStepSubTaskDto[];
  subForm(): SubtaskForm | null;
  newSubtask(): void;
  patchSub(patch: Partial<SubtaskForm>): void;
  saveSubtask(): void;
  editSubtask(sub: ProjectScopeStepSubTaskDto): void;
  deleteSubtask(sub: ProjectScopeStepSubTaskDto): Promise<void>;
}

describe('StageTaskDialogComponent', () => {
  const existing = ProjectScopeStepTaskDto.fromJS({
    id: 1, title: 'Survey', status: 'inProgress', projectScopeStepId: 3, taskTypeId: 8, engineeringType: 'civil',
    responsibility: 'internal', startDate: '2026-12-21T00:00:00Z', endDate: '2026-12-23T00:00:00Z', cost: 150, priority: 2,
  });
  const sub = (id: number, cost = 10) => ProjectScopeStepSubTaskDto.fromJS({
    id, title: `Sub ${id}`, status: 'inProgress', cost, qty: 2, projectScopeStepTaskId: 1, startDate: '2026-12-21T00:00:00Z',
  });
  const valid = (patch: Partial<TaskForm> = {}): TaskForm => ({
    ...taskForm({ task: existing }), ...patch,
  });

  describe('form checks', () => {
    it('needs a title, task type, engineering type and dates', () => {
      const blank = taskForm({ status: ProjectScopeStepStatus.NotStarted, title: '' });
      expect(Object.keys(validateTask(blank)).sort()).toEqual(['enddate', 'engineeringtype', 'startdate', 'tasktypeid', 'title']);
      expect(validateTask(valid())).toEqual({});
    });

    it('rejects a negative or zero cost, bad points and an end before the start', () => {
      expect(validateTask(valid({ cost: 0 }))['cost']).toEqual(['office.stageBoard.errors.cost']);
      expect(validateTask(valid({ cost: null }))).toEqual({});
      expect(validateTask(valid({ taskPoint: 1.5 }))['taskpoint']).toBeDefined();
      expect(validateTask(valid({ endDate: new Date(2026, 11, 20) }))['enddate']).toEqual(['office.stageBoard.errors.dateOrder']);
    });

    it('checks a sub-task', () => {
      const form: SubtaskForm = { title: 'Cable', startDate: new Date(2026, 11, 21), endDate: null, status: ProjectStatusSubTask.InProgress, cost: 0, qty: null };
      expect(validateSubtask(form)).toEqual({});
      expect(Object.keys(validateSubtask({ ...form, title: '', startDate: null, cost: -1, qty: -1 })).sort())
        .toEqual(['cost', 'qty', 'startdate', 'title']);
    });

    it('starts a new task with the stage dates and the column status', () => {
      const form = taskForm({
        status: ProjectScopeStepStatus.InProgress, title: 'Survey',
        stageDateFrom: new Date('2026-12-20T00:00:00Z'), stageDateTo: new Date('0001-01-01T00:00:00Z'),
      });
      expect(form).toEqual(jasmine.objectContaining({ title: 'Survey', status: 'inProgress', responsibility: 'internal', endDate: null }));
      expect(form.startDate).toEqual(new Date(2026, 11, 20));
    });

    it('sends UTC days and stamps completedAt when saved as completed', () => {
      const now = new Date('2026-12-20T10:00:00Z');
      const command = taskCommand(valid({ status: ProjectScopeStepStatus.Completed }), 3, now).toJSON();
      expect(command).toEqual(jasmine.objectContaining({
        id: 1, title: 'Survey', projectScopeStepId: 3, startDate: '2026-12-21T00:00:00.000Z', endDate: '2026-12-23T00:00:00.000Z',
        status: 'completed', completedAt: now.toISOString(), taskTypeId: 8, engineeringType: 'civil', cost: 150,
      }));
      expect(taskCommand(valid(), 3, now).completedAt).toBeUndefined();
    });
  });

  describe('component', () => {
    let api: jasmine.SpyObj<StageTaskApiService>;
    let confirm: jasmine.SpyObj<ConfirmService>;
    let fixture: ComponentFixture<StageTaskDialogComponent>;
    let saved: ProjectScopeStepTaskDto[];
    let deleted: number[];
    const dialog = () => fixture.componentInstance as unknown as DialogInternals;

    function open(input: TaskDialogInput, subtasks: ProjectScopeStepSubTaskDto[] = []): void {
      api.subtasksOf.and.returnValue(of(subtasks));
      TestBed.configureTestingModule({
        imports: [StageTaskDialogComponent],
        providers: [provideTranslateService(), provideNoopAnimations(), { provide: StageTaskApiService, useValue: api }, { provide: ConfirmService, useValue: confirm }],
      });
      fixture = TestBed.createComponent(StageTaskDialogComponent);
      fixture.componentRef.setInput('input', input);
      fixture.componentRef.setInput('stageId', 3);
      saved = [];
      deleted = [];
      fixture.componentInstance.saved.subscribe((task) => saved.push(task));
      fixture.componentInstance.deleted.subscribe((id) => deleted.push(id));
      fixture.detectChanges();
    }

    beforeEach(() => {
      api = jasmine.createSpyObj<StageTaskApiService>('StageTaskApiService',
        ['saveTask', 'deleteTask', 'subtasksOf', 'saveSubtask', 'deleteSubtask']);
      confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['delete', 'irreversible']);
      confirm.delete.and.resolveTo(true);
      confirm.irreversible.and.resolveTo(true);
    });

    it('does not send an incomplete task and shows server field messages', () => {
      open({ status: ProjectScopeStepStatus.NotStarted, title: 'Survey' });
      dialog().save();
      expect(api.saveTask).not.toHaveBeenCalled();
      expect(dialog().errors()['tasktypeid']).toBeDefined();

      dialog().patch({ taskTypeId: 8, engineeringType: valid().engineeringType, startDate: new Date(2026, 11, 21), endDate: new Date(2026, 11, 22) });
      expect(dialog().errors()['tasktypeid']).toBeUndefined();
      api.saveTask.and.returnValue(throwError(() => ({ response: JSON.stringify({ errors: { Cost: ["'Cost' must be greater than '0'."] } }) })));
      dialog().save();
      expect(dialog().errors()['cost']).toEqual(["'Cost' must be greater than '0'."]);
    });

    it('creates a task and lets sub-tasks be added to it', () => {
      open({ status: ProjectScopeStepStatus.NotStarted, title: 'Survey' });
      expect(fixture.nativeElement.ownerDocument.querySelector('[data-state="save-first"]')).not.toBeNull();
      dialog().patch({ taskTypeId: 8, engineeringType: valid().engineeringType, startDate: new Date(2026, 11, 21), endDate: new Date(2026, 11, 22) });
      api.saveTask.and.returnValue(of(existing));
      dialog().save();
      expect(api.saveTask.calls.mostRecent().args[0].id).toBeUndefined();
      expect(saved).toEqual([existing]);
      expect(api.subtasksOf).not.toHaveBeenCalled();
    });

    it('loads, adds, edits and deletes sub-tasks', async () => {
      open({ task: existing }, [sub(1)]);
      expect(api.subtasksOf).toHaveBeenCalledOnceWith(1);
      expect(dialog().subtasks().length).toBe(1);

      dialog().newSubtask();
      expect(dialog().subForm()?.startDate).toEqual(new Date(2026, 11, 21));
      dialog().patchSub({ title: 'Cable', cost: 20, qty: 3 });
      api.saveSubtask.and.returnValue(of(sub(2, 20)));
      dialog().saveSubtask();
      expect(api.saveSubtask.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({
        title: 'Cable', cost: 20, qty: 3, status: 'inProgress', projectScopeStepTaskId: 1, startDate: '2026-12-21T00:00:00.000Z',
      }));
      expect(dialog().subtasks().map((s) => s.id)).toEqual([1, 2]);

      dialog().editSubtask(sub(1));
      dialog().patchSub({ status: ProjectStatusSubTask.Completed });
      api.saveSubtask.and.returnValue(of(ProjectScopeStepSubTaskDto.fromJS({ ...sub(1).toJSON(), status: 'completed' })));
      dialog().saveSubtask();
      expect(api.saveSubtask.calls.mostRecent().args[0].id).toBe(1);
      expect(dialog().subtasks()[0].status).toBe(ProjectStatusSubTask.Completed);

      api.deleteSubtask.and.returnValue(of(true));
      await dialog().deleteSubtask(sub(2));
      expect(api.deleteSubtask).toHaveBeenCalledWith(2);
      expect(dialog().subtasks().map((s) => s.id)).toEqual([1]);
    });

    it('warns about the sub-tasks before deleting a task', async () => {
      open({ task: existing }, [sub(1), sub(2)]);
      api.deleteTask.and.returnValue(of(true));
      await dialog().remove();
      expect(confirm.irreversible.calls.mostRecent().args[0].message).toContain('office.stageBoard.deleteTaskMessage');
      expect(confirm.delete).not.toHaveBeenCalled();
      expect(deleted).toEqual([1]);
    });

    it('asks a plain confirmation for a task without sub-tasks', async () => {
      open({ task: existing });
      confirm.delete.and.resolveTo(false);
      await dialog().remove();
      expect(confirm.delete).toHaveBeenCalledWith('Survey');
      expect(api.deleteTask).not.toHaveBeenCalled();
    });
  });
});
