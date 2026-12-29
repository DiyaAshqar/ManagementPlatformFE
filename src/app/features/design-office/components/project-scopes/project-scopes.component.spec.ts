import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { ProjectScopeDto, ProjectScopeStepDto, ProjectScopeStepStatus, TemplateDto } from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ProjectScopeApiService } from '../../services/project-scope-api.service';
import { TemplateApiService } from '../../services/template-api.service';
import { ProjectScopesComponent, ScopeForm, StepForm, validateStep } from './project-scopes.component';

interface ScopesInternals {
  scopeForm(): ScopeForm | null;
  pickTemplate(id: number | null): void;
  toggleTemplateStep(id: number, included: boolean): void;
  moveStep(scope: ProjectScopeDto, from: number, to: number): void;
  stepForm(): StepForm | null;
  errors(): Record<string, string[]>;
  formStatusOptions(): { value: string }[];
  newScope(): void;
  patchScope(patch: object): void;
  saveScope(): void;
  deleteScope(scope: ProjectScopeDto): Promise<void>;
  newStep(scope: ProjectScopeDto): void;
  editStep(step: ProjectScopeStepDto): void;
  patchStep(patch: Partial<StepForm>): void;
  saveStep(): void;
  changeStatus(step: ProjectScopeStepDto, status: ProjectScopeStepStatus): void;
  deleteStep(step: ProjectScopeStepDto): Promise<void>;
}

describe('ProjectScopesComponent', () => {
  let api: jasmine.SpyObj<ProjectScopeApiService>;
  let templates: jasmine.SpyObj<TemplateApiService>;
  let lookups: jasmine.SpyObj<LookupService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let fixture: ComponentFixture<ProjectScopesComponent>;
  let emitted: ProjectScopeDto[][];
  const page = () => fixture.componentInstance as unknown as ScopesInternals;
  const el = () => fixture.nativeElement as HTMLElement;
  const stepIds = (scopeId: number) =>
    Array.from(el().querySelectorAll(`[data-scope="${scopeId}"] [data-step]`)).map((li) => Number(li.getAttribute('data-step')));
  const current = () => Array.from(el().querySelectorAll('[data-step].current')).map((li) => Number(li.getAttribute('data-step')));

  const step = (id: number, order: number, status = 'notStarted', scopeId = 1) => ProjectScopeStepDto.fromJS({
    id, name: `Step ${id}`, projectScopeId: scopeId, displayOrder: order, status,
    dateFrom: '2026-12-20T00:00:00Z', dateTo: '2026-12-25T00:00:00Z',
  });
  const scope = (id: number, steps: ProjectScopeStepDto[]) => new ProjectScopeDto({ id, name: `Scope ${id}`, projectId: 8, steps });

  function open(scopes: ProjectScopeDto[]): void {
    api.byProject.and.returnValue(of(scopes));
    TestBed.configureTestingModule({
      imports: [ProjectScopesComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ProjectScopeApiService, useValue: api },
        { provide: TemplateApiService, useValue: templates },
        { provide: LookupService, useValue: lookups },
        { provide: ConfirmService, useValue: confirm },
      ],
    });
    fixture = TestBed.createComponent(ProjectScopesComponent);
    fixture.componentRef.setInput('projectId', 8);
    emitted = [];
    fixture.componentInstance.scopesChange.subscribe((scopes) => emitted.push(scopes));
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ProjectScopeApiService>('ProjectScopeApiService',
      ['byProject', 'stepsOf', 'saveScope', 'deleteScope', 'saveStep', 'completeStep', 'deleteStep', 'createFromTemplate', 'reorderSteps']);
    templates = jasmine.createSpyObj<TemplateApiService>('TemplateApiService', ['list']);
    templates.list.and.returnValue(of([TemplateDto.fromJS({
      id: 26, title: 'Villa', templateSteps: [{ id: 51, name: 'Final', displayOrder: 2 }, { id: 50, name: 'Concept', displayOrder: 1 }],
    })]));
    lookups = jasmine.createSpyObj<LookupService>('LookupService', ['users']);
    lookups.users.and.returnValue(of([]));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['irreversible', 'delete']);
    confirm.irreversible.and.resolveTo(true);
    confirm.delete.and.resolveTo(true);
  });

  it('shows the steps in display order and marks the first one not completed', () => {
    open([scope(1, [step(12, 3), step(10, 1, 'completed'), step(11, 2, 'inProgress')])]);
    expect(api.byProject).toHaveBeenCalledWith(8);
    expect(stepIds(1)).toEqual([10, 11, 12]);
    expect(current()).toEqual([11]);
    const link = el().querySelector('[data-step="11"] a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/office/projects/8/stages/11');
  });

  it('shows empty states for no scopes and for a scope with no stages', () => {
    open([]);
    expect(el().querySelector('[data-state="no-scopes"]')).not.toBeNull();
    TestBed.resetTestingModule();
    open([scope(1, [])]);
    expect(el().querySelector('[data-state="no-steps"]')).not.toBeNull();
  });

  it('adds a scope to the list without reloading the others', () => {
    open([scope(1, [step(10, 1)])]);
    api.saveScope.and.returnValue(of(ProjectScopeDto.fromJS({ id: 2, name: 'Supervision', projectId: 8 })));
    page().newScope();
    page().patchScope({ name: ' Supervision ' });
    page().saveScope();
    fixture.detectChanges();
    expect(api.saveScope.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({ name: 'Supervision', projectId: 8 }));
    expect(api.byProject).toHaveBeenCalledTimes(1);
    expect(el().querySelector('[data-scope="2"] [data-state="no-steps"]')).not.toBeNull();
    expect(stepIds(1)).toEqual([10]);
  });

  it('needs a scope name and keeps the server field messages in the dialog', () => {
    open([]);
    page().newScope();
    page().saveScope();
    expect(api.saveScope).not.toHaveBeenCalled();
    expect(page().errors()['name']).toEqual(['office.projectScopes.errors.name']);

    page().patchScope({ name: 'X' });
    api.saveScope.and.returnValue(throwError(() => ({ response: JSON.stringify({ errors: { Name: ['Too short.'] } }) })));
    page().saveScope();
    expect(page().errors()['name']).toEqual(['Too short.']);
    expect(page().scopeForm()).not.toBeNull();
  });

  it('adds a scope from a template without the stages that were unticked', async () => {
    open([scope(1, [step(10, 1)])]);
    expect(templates.list).not.toHaveBeenCalled();
    page().newScope();
    fixture.detectChanges();
    await fixture.whenStable();
    page().pickTemplate(26);
    expect(page().scopeForm()?.name).toBe('Villa');
    page().toggleTemplateStep(51, false);
    page().patchScope({ name: 'Villa A', amount: 500, startDate: new Date(2026, 11, 27) });
    // The server sends the stages in any order.
    api.createFromTemplate.and.returnValue(of(ProjectScopeDto.fromJS({
      id: 3, name: 'Villa A', amount: 500, steps: [{ id: 31, name: 'B', displayOrder: 2 }, { id: 30, name: 'A', displayOrder: 1 }],
    })));
    page().saveScope();
    fixture.detectChanges();
    expect(api.createFromTemplate.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({
      projectId: 8, templateId: 26, name: 'Villa A', amount: 500, startDate: '2026-12-27', excludedStepIds: [51],
    }));
    expect(api.saveScope).not.toHaveBeenCalled();
    expect(page().scopeForm()).toBeNull();
    expect(stepIds(3)).toEqual([30, 31]);
    expect(stepIds(1)).toEqual([10]);
  });

  it('needs at least one stage of the template', async () => {
    open([]);
    page().newScope();
    fixture.detectChanges();
    await fixture.whenStable();
    page().pickTemplate(26);
    page().toggleTemplateStep(50, false);
    page().toggleTemplateStep(51, false);
    page().saveScope();
    expect(api.createFromTemplate).not.toHaveBeenCalled();
    expect(page().errors()['excludedstepids']).toEqual(['office.projectScopes.errors.stages']);
    page().toggleTemplateStep(50, true);
    expect(page().errors()['excludedstepids']).toBeUndefined();
  });

  it('moves a stage at once and puts it back if the server refuses', () => {
    const steps = [step(10, 1), step(11, 2), step(12, 3)];
    open([scope(1, steps)]);
    const reply = new Subject<boolean>();
    api.reorderSteps.and.returnValue(reply);
    page().moveStep(scope(1, steps), 2, 0);
    fixture.detectChanges();
    expect(api.reorderSteps).toHaveBeenCalledOnceWith(1, [12, 10, 11]);
    expect(stepIds(1)).toEqual([12, 10, 11]);
    expect(emitted.at(-1)?.[0].steps?.map((item) => item.displayOrder)).toEqual([1, 2, 3]);
    // One move at a time for a scope.
    page().moveStep(scope(1, steps), 0, 1);
    expect(api.reorderSteps).toHaveBeenCalledTimes(1);

    api.stepsOf.and.returnValue(of(steps));
    reply.error(new Error('refused'));
    fixture.detectChanges();
    expect(stepIds(1)).toEqual([10, 11, 12]);
  });

  it('warns that the stages go with a deleted scope', async () => {
    open([scope(1, [step(10, 1), step(11, 2)])]);
    api.deleteScope.and.returnValue(of(true));
    await page().deleteScope(scope(1, [step(10, 1), step(11, 2)]));
    expect(confirm.irreversible.calls.mostRecent().args[0].message).toContain('office.projectScopes.deleteScopeMessage');
    expect(api.deleteScope).toHaveBeenCalledWith(1);
    fixture.detectChanges();
    expect(el().querySelector('[data-scope="1"]')).toBeNull();
  });

  it('checks the stage form before sending it', () => {
    const base: StepForm = {
      scopeId: 1, name: 'Concept', status: ProjectScopeStepStatus.NotStarted, displayOrder: 1,
      dateFrom: new Date(2026, 11, 20), dateTo: new Date(2026, 11, 25),
    };
    expect(validateStep(base)).toEqual({});
    expect(validateStep({ ...base, dateTo: new Date(2026, 11, 19) })['dateto']).toEqual(['office.projectScopes.errors.dateOrder']);
    expect(Object.keys(validateStep({ ...base, name: ' ', dateFrom: null, displayOrder: 0 })))
      .toEqual(['name', 'datefrom', 'displayorder']);
  });

  it('creates a stage with UTC days and the next order, then reloads only that scope', () => {
    open([scope(1, [step(10, 1)]), scope(2, [step(20, 1, 'notStarted', 2)])]);
    api.saveStep.and.returnValue(of(step(11, 2)));
    api.stepsOf.and.returnValue(of([step(10, 1), step(11, 2)]));
    page().newStep(scope(1, [step(10, 1)]));
    expect(page().stepForm()?.displayOrder).toBe(2);
    page().patchStep({ name: 'Permit', dateFrom: new Date(2026, 11, 27), dateTo: new Date(2026, 11, 30) });
    page().saveStep();
    fixture.detectChanges();
    expect(api.saveStep.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({
      name: 'Permit', projectScopeId: 1, displayOrder: 2, status: 'notStarted',
      dateFrom: '2026-12-27T00:00:00.000Z', dateTo: '2026-12-30T00:00:00.000Z',
    }));
    expect(api.stepsOf).toHaveBeenCalledOnceWith(1);
    expect(stepIds(1)).toEqual([10, 11]);
    expect(stepIds(2)).toEqual([20]);
    expect(page().stepForm()).toBeNull();
  });

  it('reads the scope again when a stage save fails without field messages', () => {
    open([scope(1, [step(10, 1)])]);
    api.saveStep.and.returnValue(throwError(() => new Error('network')));
    api.stepsOf.and.returnValue(of([step(10, 1), step(11, 2)]));
    page().editStep(step(10, 1));
    page().saveStep();
    fixture.detectChanges();
    expect(api.stepsOf).toHaveBeenCalledWith(1);
    expect(stepIds(1)).toEqual([10, 11]);
    expect(page().stepForm()).not.toBeNull();
  });

  it('clears a field message once the field changes', () => {
    open([scope(1, [])]);
    page().newStep(scope(1, []));
    page().saveStep();
    expect(page().errors()['name']).toBeDefined();
    page().patchStep({ name: 'Concept' });
    expect(page().errors()['name']).toBeUndefined();
    expect(page().errors()['datefrom']).toBeDefined();
  });

  it('moves the current stage when a status changes, and puts it back if refused', () => {
    open([scope(1, [step(10, 1), step(11, 2)])]);
    const reply = new Subject<ProjectScopeStepDto>();
    api.completeStep.and.returnValue(reply);
    page().changeStatus(step(10, 1), ProjectScopeStepStatus.Completed);
    fixture.detectChanges();
    expect(current()).toEqual([11]);
    expect(api.completeStep).toHaveBeenCalledOnceWith(10);
    expect(api.saveStep).not.toHaveBeenCalled();
    // The header hears about the change too.
    expect(emitted.at(-1)?.[0].steps?.[0].status).toBe(ProjectScopeStepStatus.Completed);

    api.stepsOf.and.returnValue(of([step(10, 1), step(11, 2)]));
    reply.error(new Error('refused'));
    fixture.detectChanges();
    expect(current()).toEqual([10]);
  });

  it('reads the stages again after a completion, as the server may start the next one', () => {
    open([scope(1, [step(10, 1, 'inProgress'), step(11, 2)])]);
    api.completeStep.and.returnValue(of(step(10, 1, 'completed')));
    api.stepsOf.and.returnValue(of([step(10, 1, 'completed'), step(11, 2, 'inProgress')]));
    page().changeStatus(step(10, 1, 'inProgress'), ProjectScopeStepStatus.Completed);
    expect(api.stepsOf).toHaveBeenCalledOnceWith(1);
    expect(emitted.at(-1)?.[0].steps?.[1].status).toBe(ProjectScopeStepStatus.InProgress);
    expect(confirm.irreversible).not.toHaveBeenCalled();
  });

  it('asks before completing a stage while an earlier one is open', async () => {
    open([scope(1, [step(10, 1), step(11, 2)])]);
    api.completeStep.and.returnValue(of(step(11, 2, 'completed')));
    api.stepsOf.and.returnValue(of([step(10, 1), step(11, 2, 'completed')]));
    confirm.irreversible.and.resolveTo(false);
    page().changeStatus(step(11, 2), ProjectScopeStepStatus.Completed);
    await fixture.whenStable();
    expect(api.completeStep).not.toHaveBeenCalled();
    // The select goes back to the saved status.
    expect(emitted.at(-1)?.[0].steps?.[1].status).toBe(ProjectScopeStepStatus.NotStarted);

    page().editStep(step(11, 2));
    page().patchStep({ status: ProjectScopeStepStatus.Completed });
    page().saveStep();
    await fixture.whenStable();
    expect(api.saveStep).not.toHaveBeenCalled();
    expect(page().stepForm()).not.toBeNull();

    confirm.irreversible.and.resolveTo(true);
    page().changeStatus(step(11, 2), ProjectScopeStepStatus.Completed);
    await fixture.whenStable();
    expect(api.completeStep).toHaveBeenCalledOnceWith(11);
  });

  it('shows the date order as soon as both dates are picked', () => {
    open([scope(1, [])]);
    page().newStep(scope(1, []));
    page().patchStep({ dateFrom: new Date(2026, 11, 20), dateTo: new Date(2026, 11, 19) });
    expect(page().errors()['dateto']).toEqual(['office.projectScopes.errors.dateOrder']);
    page().patchStep({ dateFrom: new Date(2026, 11, 18) });
    expect(page().errors()['dateto']).toBeUndefined();
  });

  it('saves any other status with the stage itself', () => {
    open([scope(1, [step(10, 1, 'completed')])]);
    api.saveStep.and.returnValue(of(step(10, 1, 'inProgress')));
    api.stepsOf.and.returnValue(of([step(10, 1, 'inProgress')]));
    page().changeStatus(step(10, 1, 'completed'), ProjectScopeStepStatus.InProgress);
    expect(api.saveStep.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({ id: 10, status: 'inProgress' }));
    expect(api.completeStep).not.toHaveBeenCalled();
  });

  it('completes a stage from the dialog after saving its details', () => {
    open([scope(1, [step(10, 1, 'inProgress')])]);
    api.saveStep.and.returnValue(of(step(10, 1, 'inProgress')));
    api.completeStep.and.returnValue(of(step(10, 1, 'completed')));
    api.stepsOf.and.returnValue(of([step(10, 1, 'completed')]));
    page().editStep(step(10, 1, 'inProgress'));
    page().patchStep({ name: 'Renamed', status: ProjectScopeStepStatus.Completed });
    page().saveStep();
    expect(api.saveStep.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({ name: 'Renamed', status: 'inProgress' }));
    expect(api.completeStep).toHaveBeenCalledOnceWith(10);
    expect(page().stepForm()).toBeNull();
  });

  it('edits a completed stage without completing it again', () => {
    open([scope(1, [step(10, 1, 'completed')])]);
    api.saveStep.and.returnValue(of(step(10, 1, 'completed')));
    api.stepsOf.and.returnValue(of([step(10, 1, 'completed')]));
    page().editStep(step(10, 1, 'completed'));
    page().saveStep();
    expect(api.saveStep.calls.mostRecent().args[0].toJSON()).toEqual(jasmine.objectContaining({ status: 'completed' }));
    expect(api.completeStep).not.toHaveBeenCalled();
  });

  it('offers completed only for a stage that exists', () => {
    open([scope(1, [step(10, 1)])]);
    page().newStep(scope(1, []));
    expect(page().formStatusOptions().map((option) => option.value)).not.toContain('completed');
    page().editStep(step(10, 1));
    expect(page().formStatusOptions().map((option) => option.value)).toContain('completed');
  });

  it('deletes a stage after confirmation', async () => {
    open([scope(1, [step(10, 1), step(11, 2)])]);
    api.deleteStep.and.returnValue(of(true));
    await page().deleteStep(step(10, 1));
    fixture.detectChanges();
    expect(api.deleteStep).toHaveBeenCalledWith(10);
    expect(stepIds(1)).toEqual([11]);
  });

  it('shows a retry when the scopes fail to load', () => {
    api.byProject.and.returnValue(throwError(() => new Error('down')));
    TestBed.configureTestingModule({
      imports: [ProjectScopesComponent],
      providers: [provideTranslateService(), provideNoopAnimations(), provideRouter([]), { provide: ProjectScopeApiService, useValue: api }, { provide: TemplateApiService, useValue: templates }, { provide: LookupService, useValue: lookups }, { provide: ConfirmService, useValue: confirm }],
    });
    fixture = TestBed.createComponent(ProjectScopesComponent);
    fixture.componentRef.setInput('projectId', 8);
    fixture.detectChanges();
    expect(el().textContent).toContain('office.projectScopes.loadError');
  });
});
