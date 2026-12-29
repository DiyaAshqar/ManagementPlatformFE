import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ClaimDto, ClaimStatus, ClaimSummaryDto, ClientDto, GetProjectDto } from '../../../../../nswag/api-client';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { ClaimListFilters, ClaimsListComponent, claimListQuery, remaining } from './claims-list.component';

interface ListInternals {
  setFilter(patch: Partial<ClaimListFilters>): void;
}

const filters: ClaimListFilters = { status: null, projectId: 3, dueFrom: null, dueTo: null, page: 2, size: 20 };

describe('claims list helpers', () => {
  it('works out the remaining amount, never below 0', () => {
    expect(remaining(ClaimDto.fromJS({ amount: 500, paidAmount: 120 }))).toBe(380);
    expect(remaining(ClaimDto.fromJS({ amount: 500, paidAmount: 600 }))).toBe(0);
    expect(remaining(ClaimDto.fromJS({ amount: 500, paidAmount: 0, status: 'cancelled' }))).toBeNull();
  });

  it('uses the fixed project over the project filter', () => {
    expect(claimListQuery(filters, null)).toEqual(jasmine.objectContaining({ page: 2, size: 20, projectId: 3, status: undefined }));
    expect(claimListQuery(filters, 8).projectId).toBe(8);
  });
});

describe('ClaimsListComponent', () => {
  let api: jasmine.SpyObj<ClaimApiService>;
  let fixture: ComponentFixture<ClaimsListComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(el().querySelectorAll('[data-claim]')).map((row) => row.getAttribute('data-claim'));
  const headers = () => Array.from(el().querySelectorAll('th')).map((th) => th.textContent?.trim());

  const claims = [
    ClaimDto.fromJS({ id: 4, number: 'CL-0004', projectId: 8, clientId: 1, type: 'additional', amount: 500, paidAmount: 0, status: 'due', dueDate: '2027-01-05T00:00:00Z' }),
    ClaimDto.fromJS({ id: 1, number: 'CL-0001', projectId: 8, clientId: 1, type: 'scheduledPayment', percentage: 50, amount: 5650, paidAmount: 650, status: 'overdue' }),
  ];
  const summary = ClaimSummaryDto.fromJS({ due: { count: 1, totalAmount: 500 }, overdue: { count: 1, totalAmount: 5650 }, sent: { count: 0, totalAmount: 0 }, scheduled: { count: 2, totalAmount: 5545 } });

  function open(projectId: number | null, items = claims): void {
    api.list.and.returnValue(of({ page: { items, pageNumber: 1, pageSize: 10, totalRecords: items.length }, summary }));
    TestBed.configureTestingModule({
      imports: [ClaimsListComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ClaimApiService, useValue: api },
        { provide: OfficeProjectApiService, useValue: { list: () => of({ items: [GetProjectDto.fromJS({ id: 8, title: 'Villa' })] }) } },
        { provide: LookupService, useValue: { clients: () => of([ClientDto.fromJS({ id: 1, representerName: 'Ethan', contactPerson: 'Ea' })]) } },
      ],
    });
    fixture = TestBed.createComponent(ClaimsListComponent);
    fixture.componentRef.setInput('projectId', projectId);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ClaimApiService>('ClaimApiService', ['list']);
  });

  it('shows the summary cards and the claims with their project and client', async () => {
    open(null);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rows()).toEqual(['4', '1']);
    const counts = Array.from(el().querySelectorAll('[data-summary] [data-field="count"]')).map((card) => card.textContent?.trim());
    expect(counts.length).toBe(4);
    const first = el().querySelector('[data-claim="1"]')!.textContent!;
    expect(first).toContain('Villa');
    expect(first).toContain('Ethan');
    expect(el().querySelector('[data-claim="1"] [data-field="remaining"]')?.textContent).toContain('5,000');
    expect(el().querySelector('[data-filter="project"]')).not.toBeNull();
  });

  it('lists one project without the project column and filter', () => {
    open(8);
    expect(api.list.calls.mostRecent().args[0].projectId).toBe(8);
    expect(headers()).not.toContain('office.claims.project');
    expect(el().querySelector('[data-filter="project"]')).toBeNull();
  });

  it('loads the first page again when a filter changes', () => {
    open(null);
    (fixture.componentInstance as unknown as ListInternals).setFilter({ status: ClaimStatus.Overdue });
    expect(api.list.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ page: 1, status: ClaimStatus.Overdue }));
  });

  it('offers to create the first claim when there are none', () => {
    open(8, []);
    expect(el().querySelector('[data-state="empty"]')?.textContent).toContain('office.claims.empty');
  });

  it('shows a retry when the claims cannot load', () => {
    api.list.and.returnValue(throwError(() => new Error('down')));
    TestBed.configureTestingModule({
      imports: [ClaimsListComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(), provideRouter([]),
        { provide: ClaimApiService, useValue: api },
        { provide: OfficeProjectApiService, useValue: { list: () => of({ items: [] }) } },
        { provide: LookupService, useValue: { clients: () => of([]) } },
      ],
    });
    fixture = TestBed.createComponent(ClaimsListComponent);
    fixture.detectChanges();
    expect(el().querySelector('app-load-error')).not.toBeNull();
  });
});
