import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';

import { ClientDto, GetProjectDto, ProjectStatus, ProjectUserDto, UserDto } from '../../../../../nswag/api-client';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { EditProjectDialogComponent } from '../../components/edit-project-dialog/edit-project-dialog.component';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { OfficeProjectDetailsComponent } from './project-details.component';

interface DetailsInternals {
  toAdd: number[];
  addMembers(): void;
  removeMember(member: ProjectUserDto): void;
  remove(): Promise<void>;
  refreshProjectStatus(): void;
}

describe('OfficeProjectDetailsComponent', () => {
  let api: jasmine.SpyObj<OfficeProjectApiService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let navigate: jasmine.Spy;
  let fixture: ComponentFixture<OfficeProjectDetailsComponent>;
  const page = () => fixture.componentInstance as unknown as DetailsInternals;
  const el = () => fixture.nativeElement as HTMLElement;
  const members = () => Array.from(el().querySelectorAll('#project-team [data-user]')).map((li) => Number(li.getAttribute('data-user')));

  const project = GetProjectDto.fromJS({
    id: 8, projectNumber: '0062026', title: 'Villa project', clientId: 1, status: 'toDO', projectType: 'consultation',
    startDate: '2026-12-19T00:00:00Z', endDate: '0001-01-01T00:00:00', budget: 11300, contractValue: 11300, receivedAmount: 0, managerId: 3, manager: 'Mahmoud',
    quotationId: 4, quotation: { id: 4, referenceNumber: 'Q-4-R1' },
    projectScopes: [{ id: 3, name: 'Design', steps: [{ id: 10, name: 'Concept', displayOrder: 1, status: 'notStarted' }] }],
  });
  const member = (userId: number, fullName: string) => ProjectUserDto.fromJS({ userId, projectId: 8, fullName });

  function open(id = '8'): void {
    TestBed.configureTestingModule({
      imports: [OfficeProjectDetailsComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id })) } },
        { provide: OfficeProjectApiService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        {
          provide: LookupService,
          useValue: {
            clients: () => of([ClientDto.fromJS({ id: 1, contactPerson: 'Ahmad' })]),
            users: () => of([UserDto.fromJS({ id: 1, fullName: 'Sara', isActive: true }), UserDto.fromJS({ id: 2, fullName: 'Omar', isActive: true })]),
          },
        },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(OfficeProjectDetailsComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<OfficeProjectApiService>('OfficeProjectApiService', ['get', 'users', 'assign', 'unassign', 'delete']);
    api.get.and.returnValue(of(project));
    api.users.and.returnValue(of([member(1, 'Sara')]));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['delete']);
    confirm.delete.and.resolveTo(true);
  });

  it('shows the header with the client, the step and a link to the source quotation', async () => {
    open();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = el().textContent ?? '';
    expect(text).toContain('Villa project');
    expect(text).toContain('0062026');
    expect(el().querySelector('[data-field="client"]')?.textContent).toContain('Ahmad');
    expect(el().querySelector('[data-field="manager"]')?.textContent).toContain('Mahmoud');
    expect(text).toContain('Design · Concept');
    expect(text).not.toContain('0001');
    const link = el().querySelector('[data-field="quotation"]') as HTMLAnchorElement;
    expect(link.textContent).toContain('Q-4-R1');
    expect(link.getAttribute('href')).toBe('/office/quotes/4/preview');
  });

  it('adds members at once and keeps the team the server returns', () => {
    const reply = new Subject<ProjectUserDto[]>();
    api.assign.and.returnValue(reply);
    open();
    page().toAdd = [2];
    page().addMembers();
    fixture.detectChanges();
    expect(members()).toEqual([1, 2]);
    expect(api.assign).toHaveBeenCalledWith(8, [2]);
    reply.next([member(1, 'Sara'), member(2, 'Omar')]);
    reply.complete();
    fixture.detectChanges();
    expect(members()).toEqual([1, 2]);
  });

  it('puts the team back when adding fails', () => {
    api.assign.and.returnValue(throwError(() => new Error('refused')));
    open();
    page().toAdd = [2];
    page().addMembers();
    fixture.detectChanges();
    expect(members()).toEqual([1]);
    expect(page().toAdd).toEqual([2]);
  });

  it('removes a member and puts them back when the server refuses', () => {
    api.unassign.and.returnValue(of([]));
    open();
    page().removeMember(member(1, 'Sara'));
    fixture.detectChanges();
    expect(api.unassign).toHaveBeenCalledWith(8, [1]);
    expect(el().querySelector('[data-state="no-team"]')).not.toBeNull();

    api.users.and.returnValue(of([member(1, 'Sara')]));
    api.unassign.and.returnValue(throwError(() => new Error('refused')));
    TestBed.resetTestingModule();
    open();
    page().removeMember(member(1, 'Sara'));
    fixture.detectChanges();
    expect(members()).toEqual([1]);
  });

  it('deletes after confirmation and goes back to the list', async () => {
    api.delete.and.returnValue(of(true));
    open();
    await page().remove();
    expect(api.delete).toHaveBeenCalledWith(8);
    expect(navigate).toHaveBeenCalledWith(['/office/projects']);
  });

  it('does not delete when the confirmation is declined', async () => {
    confirm.delete.and.resolveTo(false);
    open();
    await page().remove();
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('opens the edit dialog and reloads the header after saving', () => {
    open();
    (el().querySelector('[data-action="edit"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(EditProjectDialogComponent))).not.toBeNull();

    api.get.and.returnValue(of(GetProjectDto.fromJS({ ...project.toJSON(), title: 'Renamed' })));
    fixture.debugElement.query(By.directive(EditProjectDialogComponent)).componentInstance.saved.emit();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(EditProjectDialogComponent))).toBeNull();
    expect(el().querySelector('h1')?.textContent).toContain('Renamed');
  });

  it('shows the server project status after a stage save without reloading the team', () => {
    open();
    api.get.and.returnValue(of(new GetProjectDto({ ...project, status: ProjectStatus.InProgress })));

    page().refreshProjectStatus();
    fixture.detectChanges();

    const badge = fixture.debugElement.query(By.directive(StatusBadgeComponent)).componentInstance as StatusBadgeComponent;
    expect(badge.value()).toBe(ProjectStatus.InProgress);
    expect(api.get.calls.allArgs()).toEqual([[8], [8]]);
    expect(api.users).toHaveBeenCalledOnceWith(8);
  });

  it('says the project was not found', () => {
    api.get.and.returnValue(throwError(() => new ApiResponseError('Resource not found')));
    open('999');
    expect(el().querySelector('[data-state="not-found"]')?.textContent).toContain('office.projectDetails.notFound');
  });

  it('shows a retry when loading fails for another reason', () => {
    api.get.and.returnValue(throwError(() => new Error('down')));
    open();
    expect(el().textContent).toContain('office.projectDetails.loadError');
  });
});
