import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import {
  GetProjectDto,
  LookupDto,
  ProjectScopeStepDto,
  ProjectScopeStepStatus,
  ProjectScopeStepTaskDto,
  UserDto,
} from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { StageTaskApiService } from '../../services/stage-task-api.service';
import { OfficeStageBoardComponent } from './stage-board.component';

interface BoardInternals {
  move(task: ProjectScopeStepTaskDto, status: ProjectScopeStepStatus | undefined): void;
  setQuickTitle(status: string, title: string): void;
  quickAdd(status: ProjectScopeStepStatus): void;
  editing(): unknown;
  assignee: { set(value: number | null): void };
  onSaved(task: ProjectScopeStepTaskDto): void;
  onDeleted(id: number): void;
}

describe('OfficeStageBoardComponent', () => {
  let api: jasmine.SpyObj<StageTaskApiService>;
  let fixture: ComponentFixture<OfficeStageBoardComponent>;
  const page = () => fixture.componentInstance as unknown as BoardInternals;
  const el = () => fixture.nativeElement as HTMLElement;
  const column = (status: string) =>
    Array.from(el().querySelectorAll(`[data-column="${status}"] [data-task]`)).map((card) => Number(card.getAttribute('data-task')));
  const total = () => el().querySelector('[data-field="total-cost"]')?.textContent?.trim();

  const task = (id: number, status: string, cost: number, assignTo?: number) => ProjectScopeStepTaskDto.fromJS({
    id, title: `Task ${id}`, status, cost, assignTo, projectScopeStepId: 3, taskTypeId: 8, engineeringType: 'civil',
    responsibility: 'internal', startDate: '2026-12-21T00:00:00Z', endDate: '2026-12-23T00:00:00Z', priority: 2,
  });

  function open(tasks: ProjectScopeStepTaskDto[], stage$ = of(ProjectScopeStepDto.fromJS({
    id: 3, name: 'Syndicate Licensing', projectScopeId: 2, status: 'inProgress', dateFrom: '2026-12-20T00:00:00Z', dateTo: '2026-12-25T00:00:00Z',
  }))): void {
    api.stage.and.returnValue(stage$);
    api.tasksOf.and.returnValue(of(tasks));
    TestBed.configureTestingModule({
      imports: [OfficeStageBoardComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: '8', stageId: '3' })) } },
        { provide: StageTaskApiService, useValue: api },
        { provide: OfficeProjectApiService, useValue: { get: () => of(GetProjectDto.fromJS({ id: 8, title: 'Villa', projectScopes: [{ id: 2, name: 'Design' }] })) } },
        { provide: ConfirmService, useValue: jasmine.createSpyObj('ConfirmService', ['delete', 'irreversible']) },
        {
          provide: LookupService,
          useValue: {
            users: () => of([UserDto.fromJS({ id: 1, fullName: 'Omar Ali' }), UserDto.fromJS({ id: 2, fullName: 'Sara' })]),
            get: () => of({ taskType: [LookupDto.fromJS({ id: 8, name: 'General' })] }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(OfficeStageBoardComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<StageTaskApiService>('StageTaskApiService',
      ['stage', 'tasksOf', 'saveTask', 'deleteTask', 'subtasksOf', 'saveSubtask', 'deleteSubtask']);
    api.subtasksOf.and.returnValue(of([]));
  });

  it('shows the stage header, the scope name and the total cost', () => {
    open([task(1, 'notStarted', 100), task(2, 'completed', 50.5)]);
    expect(api.stage).toHaveBeenCalledWith(3);
    expect(api.tasksOf).toHaveBeenCalledWith(3);
    expect(el().querySelector('h1')?.textContent).toContain('Syndicate Licensing');
    expect(el().querySelector('[data-field="scope"]')?.textContent).toContain('Design');
    expect(total()).toContain('150.5');
  });

  it('loads each task into the column of its status, with an empty placeholder', () => {
    open([task(1, 'notStarted', 1), task(2, 'inProgress', 1), task(3, 'inProgress', 1)]);
    expect(column('notStarted')).toEqual([1]);
    expect(column('inProgress')).toEqual([2, 3]);
    expect(column('completed')).toEqual([]);
    expect(el().querySelector('[data-column="completed"] [data-state="empty-column"]')).not.toBeNull();
    expect(el().querySelector('[data-task="1"] .avatar')).toBeNull();
  });

  it('moves a card at once, saves the whole task and keeps the server copy', () => {
    open([task(1, 'notStarted', 10)]);
    const reply = new Subject<ProjectScopeStepTaskDto>();
    api.saveTask.and.returnValue(reply);
    (el().querySelector('[data-task="1"] [data-action="move-next"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(column('inProgress')).toEqual([1]);
    expect(api.saveTask.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({
      id: 1, status: 'inProgress', cost: 10, taskTypeId: 8, engineeringType: 'civil', projectScopeStepId: 3,
    }));
    reply.next(task(1, 'inProgress', 10));
    reply.complete();
    fixture.detectChanges();
    expect(column('inProgress')).toEqual([1]);
  });

  it('stamps completedAt when a card goes to Done', () => {
    open([task(1, 'inProgress', 10)]);
    api.saveTask.and.returnValue(new Subject());
    page().move(task(1, 'inProgress', 10), ProjectScopeStepStatus.Completed);
    expect(api.saveTask.calls.mostRecent().args[0].completedAt).toEqual(jasmine.any(Date));
  });

  it('puts the card back when the move is refused', () => {
    open([task(1, 'notStarted', 10)]);
    api.saveTask.and.returnValue(throwError(() => new Error('refused')));
    page().move(task(1, 'notStarted', 10), ProjectScopeStepStatus.InProgress);
    fixture.detectChanges();
    expect(column('notStarted')).toEqual([1]);
    expect(column('inProgress')).toEqual([]);
  });

  it('has no previous button in the first column and no next button in the last', () => {
    open([task(1, 'notStarted', 1), task(2, 'completed', 1)]);
    const disabled = (id: number, action: string) =>
      (el().querySelector(`[data-task="${id}"] [data-action="${action}"] button`) as HTMLButtonElement).disabled;
    expect(disabled(1, 'move-prev')).toBeTrue();
    expect(disabled(1, 'move-next')).toBeFalse();
    expect(disabled(2, 'move-next')).toBeTrue();
  });

  it('filters by assignee without changing the total', () => {
    open([task(1, 'notStarted', 10, 1), task(2, 'notStarted', 20, 2), task(3, 'inProgress', 5)]);
    page().assignee.set(2);
    fixture.detectChanges();
    expect(column('notStarted')).toEqual([2]);
    expect(column('inProgress')).toEqual([]);
    expect(total()).toContain('35');
  });

  it('opens the dialog from quick add in that column', () => {
    open([]);
    page().setQuickTitle('inProgress', '  Survey ');
    page().quickAdd(ProjectScopeStepStatus.InProgress);
    expect(page().editing()).toEqual(jasmine.objectContaining({ status: 'inProgress', title: 'Survey' }));
    page().setQuickTitle('notStarted', ' ');
    expect(api.saveTask).not.toHaveBeenCalled();
  });

  it('updates the total when a task is added or deleted', () => {
    open([task(1, 'notStarted', 10)]);
    page().onSaved(task(2, 'notStarted', 15));
    fixture.detectChanges();
    expect(total()).toContain('25');
    page().onDeleted(1);
    fixture.detectChanges();
    expect(total()).toContain('15');
    expect(column('notStarted')).toEqual([2]);
  });

  it('shows not found for an unknown stage', () => {
    open([], throwError(() => new ApiResponseError('Not found')));
    expect(el().querySelector('[data-state="not-found"]')).not.toBeNull();
  });
});
