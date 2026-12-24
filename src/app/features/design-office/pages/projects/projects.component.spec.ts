import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ClientDto, GetProjectDto } from '../../../../../nswag/api-client';
import { LookupService } from '../../../../shared/services/lookup.service';
import { PagedResult } from '../../../../shared/utils/api-response.util';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { OfficeProjectsComponent, projectListQuery, readProjectListFilters } from './projects.component';

describe('OfficeProjectsComponent', () => {
  let api: jasmine.SpyObj<OfficeProjectApiService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let navigate: jasmine.Spy;
  let fixture: ComponentFixture<OfficeProjectsComponent>;

  const project = (id: number, extra: object = {}) => GetProjectDto.fromJS({
    id, projectNumber: `P-${id}`, title: `Project ${id}`, clientId: 1, status: 'toDO', projectType: 'consultation',
    startDate: '2026-12-01T00:00:00Z', endDate: '0001-01-01T00:00:00',
    projectScopes: [{ id: 3, name: 'Design', steps: [
      { id: 11, name: 'Permit', displayOrder: 2, status: 'notStarted' },
      { id: 10, name: 'Concept', displayOrder: 1, status: 'completed' },
    ] }],
    ...extra,
  });
  const page = (items: GetProjectDto[], totalRecords = items.length): PagedResult<GetProjectDto> =>
    ({ items, totalRecords, pageNumber: 1, pageSize: 10 });
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const stepCell = () => (fixture.nativeElement as HTMLElement).querySelector('[data-cell="step"]')?.textContent ?? '';

  function open(query: Params = {}): void {
    params = new BehaviorSubject(convertToParamMap(query));
    TestBed.configureTestingModule({
      imports: [OfficeProjectsComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params, snapshot: { queryParamMap: params.value } } },
        { provide: OfficeProjectApiService, useValue: api },
        { provide: LookupService, useValue: { clients: () => of([ClientDto.fromJS({ id: 1, contactPerson: 'Ahmad' })]) } },
      ],
    });
    // The router writes the query string; the route then emits it, as in the app.
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.callFake((_commands, extras) => {
      const next = Object.fromEntries(Object.entries(extras?.queryParams ?? {}).filter(([, value]) => value != null));
      params.next(convertToParamMap(next));
      return Promise.resolve(true);
    });
    fixture = TestBed.createComponent(OfficeProjectsComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<OfficeProjectApiService>('OfficeProjectApiService', ['list']);
    api.list.and.returnValue(of(page([project(1)])));
  });

  it('sends every filter and the page from the URL', () => {
    open({ q: ' villa ', client: '7', scope: 'Design', step: 'inProgress', status: 'review', page: '3', size: '20' });
    expect(api.list).toHaveBeenCalledWith({
      page: 3, size: 20, title: 'villa', clientId: 7, scopeName: 'Design', stepStatus: 'inProgress' as never, status: 'review' as never,
    });
  });

  it('ignores values in the URL it does not know', () => {
    const filters = readProjectListFilters(convertToParamMap({ step: 'nope', status: 'active', client: 'x', page: '0', size: '7' }));
    expect(filters).toEqual({ title: '', clientId: null, scopeName: '', stepStatus: null, status: null, page: 1, size: 10 });
    expect(projectListQuery(filters)).toEqual(jasmine.objectContaining({ clientId: undefined, stepStatus: undefined, status: undefined }));
  });

  it('shows the client, the step the project is on and no placeholder end date', async () => {
    open();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('P-1');
    expect(text()).toContain('Ahmad');
    // No current step from the backend: the first step not completed.
    expect(stepCell()).toContain('Design');
    expect(stepCell()).toContain('Permit');
    expect(text()).not.toContain('0001');
  });

  it('prefers the current step the backend sends', () => {
    api.list.and.returnValue(of(page([project(1, { currentStep: { id: 10, name: 'Concept', status: 'inProgress' } })])));
    open();
    expect(stepCell()).toContain('Concept');
  });

  it('puts a filter change in the URL and starts from the first page', () => {
    open({ page: '2' });
    (fixture.componentInstance as unknown as { setStatus(status: string): void }).setStatus('completed');
    expect(navigate).toHaveBeenCalled();
    expect(api.list.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ status: 'completed' as never, page: 1 }));
  });

  it('waits for typing to stop before searching by title', fakeAsync(() => {
    open();
    const component = fixture.componentInstance as unknown as { onTitle(text: string): void };
    component.onTitle('vil');
    component.onTitle('villa');
    tick(400);
    expect(api.list.calls.count()).toBe(2);
    expect(api.list.calls.mostRecent().args[0].title).toBe('villa');
  }));

  it('says when no project matches and offers to clear the filters', () => {
    api.list.and.returnValue(of(page([])));
    open({ status: 'completed' });
    expect(text()).toContain('office.projectList.noMatches');
    api.list.and.returnValue(of(page([])));
    TestBed.resetTestingModule();
    open();
    expect(text()).toContain('office.projectList.empty');
  });

  it('shows a retry when the first page fails', () => {
    api.list.and.returnValue(throwError(() => new Error('down')));
    open();
    expect(text()).toContain('office.projectList.listError');
  });
});
