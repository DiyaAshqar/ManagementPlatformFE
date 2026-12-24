import { HttpClient, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ExpenseClient, ProjectType } from '../../../../nswag/api-client';
import { ExpenseApiService } from './expense-api.service';

describe('ExpenseApiService', () => {
  let http: HttpTestingController;
  let service: ExpenseApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    service = new ExpenseApiService(new ExpenseClient(TestBed.inject(HttpClient)));
  });

  afterEach(() => http.verify());

  it('scopes milestone expenses by construction project and stage', async () => {
    const response = firstValueFrom(service.getByProjectStageId(51, 6));

    const request = http.expectOne(req => req.method === 'GET' && req.url.startsWith('/api/Expense/by-project?'));
    const filters = new URL(request.request.url, 'https://example.test').searchParams;
    expect(filters.get('ProjectStageId')).toBe('51');
    expect(filters.get('ProjectId')).toBe('6');
    expect(filters.get('ProjectType')).toBe(ProjectType.Construction);
    request.flush(new Blob(['{"succeeded":true}'], { type: 'application/json' }));
    expect((await response).succeeded).toBeTrue();
  });
});
