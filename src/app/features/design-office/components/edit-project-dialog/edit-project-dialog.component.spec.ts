import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ClientDto, GetProjectDto, ProjectStatus, UserDto } from '../../../../../nswag/api-client';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { EditProjectDialogComponent, ProjectForm, projectCommand, projectForm, validateProject } from './edit-project-dialog.component';

interface DialogInternals {
  form(): ProjectForm;
  patch(patch: Partial<ProjectForm>): void;
  save(): void;
  errors(): Record<string, string[]>;
  message(): string | null;
  clientOptions(): { value: number; label: string }[];
  managerOptions(): { value: number; label: string }[];
  budgetLocked(): boolean;
}

const project = GetProjectDto.fromJS({
  id: 9, title: 'Villa', description: 'Old', clientId: 3, status: 'toDO', projectType: 'consultation',
  startDate: '2026-12-21T08:05:56Z', endDate: '0001-01-01T00:00:00', budget: 10200, managerId: 5, manager: 'Mahmoud', quotationId: 7, landInformationId: 7,
  projectScopes: [{ id: 6, name: 'Design', steps: [] }],
});

describe('projectForm', () => {
  it('leaves an end date that was never set empty', () => {
    const form = projectForm(project);
    expect(form.endDate).toBeNull();
    expect(form.startDate).toEqual(new Date(2026, 11, 21));
  });
});

describe('validateProject', () => {
  const form = projectForm(project);

  it('accepts a project without an end date', () => {
    expect(validateProject(form)).toEqual({});
  });

  it('refuses what the backend would save anyway', () => {
    expect(Object.keys(validateProject({ ...form, title: ' ', clientId: null, startDate: null, budget: -5 })))
      .toEqual(['title', 'clientid', 'startdate', 'budget']);
    expect(Object.keys(validateProject({ ...form, endDate: new Date(2026, 11, 20) }))).toEqual(['enddate']);
    expect(validateProject({ ...form, endDate: new Date(2026, 11, 21) })).toEqual({});
  });
});

describe('projectCommand', () => {
  it('sends back the links the form does not show and leaves the scopes out', () => {
    const body = projectCommand({ ...projectForm(project), title: ' New ', budget: 12000 }, project).toJSON();
    expect(body.id).toBe(9);
    expect(body.title).toBe('New');
    expect(body.quotationId).toBe(7);
    expect(body.landInformationId).toBe(7);
    expect(body.projectType).toBe('consultation');
    expect(body.managerId).toBe(5);
    expect(body.budget).toBe(12000);
    expect('contractValue' in body).toBeFalse();
    expect('projectScopes' in body).toBeFalse();
    expect(body.endDate).toBeUndefined();
  });

  it('keeps the start time while the day is the same, and sends a new day as UTC midnight', () => {
    const form = projectForm(project);
    expect(projectCommand(form, project).toJSON().startDate).toBe('2026-12-21T08:05:56.000Z');
    expect(projectCommand({ ...form, startDate: new Date(2026, 11, 25) }, project).toJSON().startDate).toBe('2026-12-25T00:00:00.000Z');
  });
});

describe('EditProjectDialogComponent', () => {
  let api: jasmine.SpyObj<OfficeProjectApiService>;
  let fixture: ComponentFixture<EditProjectDialogComponent>;
  let saved: jasmine.Spy;
  const dialog = () => fixture.componentInstance as unknown as DialogInternals;

  beforeEach(() => {
    api = jasmine.createSpyObj<OfficeProjectApiService>('OfficeProjectApiService', ['get', 'update']);
    api.get.and.returnValue(of(project));
    api.update.and.returnValue(of(9));
    TestBed.configureTestingModule({
      imports: [EditProjectDialogComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        { provide: OfficeProjectApiService, useValue: api },
        { provide: LookupService, useValue: {
          clients: () => of([ClientDto.fromJS({ id: 1, contactPerson: 'Ahmad' })]),
          users: () => of([UserDto.fromJS({ id: 2, fullName: 'Sara', isActive: true }), UserDto.fromJS({ id: 4, fullName: 'Left', isActive: false })]),
        } },
      ],
    });
    fixture = TestBed.createComponent(EditProjectDialogComponent);
    fixture.componentRef.setInput('project', project);
    saved = jasmine.createSpy('saved');
    fixture.componentInstance.saved.subscribe(saved);
    fixture.detectChanges();
  });

  it('starts from the project and keeps its client selectable', async () => {
    await fixture.whenStable();
    expect(dialog().form().title).toBe('Villa');
    expect(dialog().clientOptions().map((option) => option.value)).toEqual([3, 1]);
  });

  it('edits the budget only when the project does not come from a quotation', () => {
    expect(dialog().budgetLocked()).toBeTrue();
    fixture.componentRef.setInput('project', GetProjectDto.fromJS({ ...project.toJSON(), quotationId: undefined }));
    expect(dialog().budgetLocked()).toBeFalse();
  });

  it('saves the changes', () => {
    dialog().patch({ title: 'Villa 2', status: ProjectStatus.InProgress });
    dialog().save();
    const command = api.update.calls.mostRecent().args[0];
    expect(command.title).toBe('Villa 2');
    expect(command.status).toBe(ProjectStatus.InProgress);
    expect(saved).toHaveBeenCalledTimes(1);
  });

  it('offers the active users as managers and keeps the current one selectable', async () => {
    await fixture.whenStable();
    expect(dialog().managerOptions()).toEqual([{ value: 5, label: 'Mahmoud' }, { value: 2, label: 'Sara' }]);
  });

  it('saves a new manager, and none when it is cleared', () => {
    dialog().patch({ managerId: 2 });
    dialog().save();
    expect(api.update.calls.mostRecent().args[0].managerId).toBe(2);
    dialog().patch({ managerId: null });
    dialog().save();
    expect(api.update.calls.mostRecent().args[0].toJSON().managerId).toBeNull();
  });

  it('does not call the server with an invalid form', () => {
    dialog().patch({ title: '' });
    dialog().save();
    expect(Object.keys(dialog().errors())).toEqual(['title']);
    expect(api.get).not.toHaveBeenCalled();
  });

  it('does not save a project that was deleted meanwhile', () => {
    api.get.and.returnValue(throwError(() => new ApiResponseError('Resource not found')));
    dialog().save();
    expect(api.update).not.toHaveBeenCalled();
    expect(saved).not.toHaveBeenCalled();
    expect(dialog().message()).toBe('office.projectDetails.notFound');
  });
});
