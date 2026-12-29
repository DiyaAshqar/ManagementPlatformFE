import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Params, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ClientDto, QuotationDto, QuotationStatus } from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { PagedResult } from '../../../../shared/utils/api-response.util';
import { QuotationApiService } from '../../services/quotation-api.service';
import { OfficeQuoteListComponent, quoteListQuery, readQuoteListFilters } from './quote-list.component';

describe('OfficeQuoteListComponent', () => {
  let api: jasmine.SpyObj<QuotationApiService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let navigate: jasmine.Spy;
  let fixture: ComponentFixture<OfficeQuoteListComponent>;

  const quote = (id: number, status: QuotationStatus) => QuotationDto.fromJS({
    id, status, referenceNumber: `Q-${id}`, title: `Quote ${id}`, clientId: 1, revisionNumber: 0,
    quotationDate: '2026-12-01T00:00:00Z', financialDetails: { totalAmount: 1500, currencyCode: 'JOD' },
  });
  const page = (items: QuotationDto[], totalRecords = items.length): PagedResult<QuotationDto> =>
    ({ items, totalRecords, pageNumber: 1, pageSize: 10 });
  const lastQuery = () => api.list.calls.mostRecent().args[0].toJSON();
  const all = (selector: string) => Array.from(fixture.nativeElement.querySelectorAll(selector)) as HTMLElement[];
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  function open(query: Params = {}): void {
    params = new BehaviorSubject(convertToParamMap(query));
    TestBed.configureTestingModule({
      imports: [OfficeQuoteListComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { queryParamMap: params, snapshot: { queryParamMap: params.value } } },
        { provide: QuotationApiService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: LookupService, useValue: { clients: () => of([ClientDto.fromJS({ id: 1, contactPerson: 'Ahmad' })]) } },
      ],
    });
    // The router writes the query string; the route then emits it, as in the app.
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.callFake((_commands, extras) => {
      const next = Object.fromEntries(Object.entries(extras?.queryParams ?? {}).filter(([, value]) => value != null));
      params.next(convertToParamMap(next));
      return Promise.resolve(true);
    });
    fixture = TestBed.createComponent(OfficeQuoteListComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<QuotationApiService>('QuotationApiService', ['list', 'delete']);
    api.list.and.returnValue(of(page([quote(1, QuotationStatus.Draft)])));
    api.delete.and.returnValue(of(true));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['delete']);
    confirm.delete.and.resolveTo(true);
  });

  it('sends the filters from the URL and the page in the request body', () => {
    open({ status: 'sent', client: '7', from: '2026-12-01', to: '2026-12-31', q: ' villa ', page: '3', size: '20' });
    expect(lastQuery()).toEqual(jasmine.objectContaining({
      requestParameter: jasmine.objectContaining({ pageNumber: 3, pageSize: 20, filter: 'villa' }),
      status: 'sent',
      clientId: 7,
      // Calendar days go as UTC midnight so the server sees the same day.
      dateFrom: '2026-12-01T00:00:00.000Z',
      dateTo: '2026-12-31T00:00:00.000Z',
    }));
  });

  it('does not offer to delete an approved or converted quotation', () => {
    api.list.and.returnValue(of(page([quote(1, QuotationStatus.Draft), quote(2, QuotationStatus.Approved)])));
    open();
    expect(all('button[aria-label="common.delete"]').length).toBe(1);
  });

  it('ignores values in the URL it does not know', () => {
    const filters = readQuoteListFilters(convertToParamMap({ status: 'nope', client: 'x', from: '1/2/2026', page: '-1', size: '7' }));
    expect(filters).toEqual({ status: null, clientId: null, from: null, to: null, search: '', page: 1, size: 10 });
    const body = quoteListQuery(filters).toJSON();
    expect(body['status']).toBeUndefined();
    expect(body['requestParameter'].filter).toBeUndefined();
  });

  it('offers every quotation status in the status filter', () => {
    open();
    const values = (fixture.componentInstance as unknown as { statusOptions: () => { value: string }[] })
      .statusOptions().map((option) => option.value);
    expect(values).toEqual(Object.values(QuotationStatus));
  });

  it('keeps a filter change in the URL and starts again from the first page', () => {
    open({ page: '2' });
    (fixture.componentInstance as unknown as { setStatus(s: QuotationStatus): void }).setStatus(QuotationStatus.Approved);
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual(jasmine.objectContaining({ status: 'approved', page: null }));
    expect(lastQuery()).toEqual(jasmine.objectContaining({ status: 'approved' }));
    expect(lastQuery().requestParameter.pageNumber).toBe(1);
  });

  it('shows edit only for Draft and Changes requested', async () => {
    api.list.and.returnValue(of(page(Object.values(QuotationStatus).map((status, index) => quote(index + 1, status)))));
    open();
    await fixture.whenStable();
    fixture.detectChanges();
    const rows = all('tbody tr');
    const editable = rows.map((row) => !!row.querySelector('[aria-label="common.edit"]'));
    expect(editable).toEqual(Object.values(QuotationStatus).map((status) =>
      status === QuotationStatus.Draft || status === QuotationStatus.ChangesRequested));
    expect(rows[0].textContent).toContain('Q-1');
    expect(rows[0].textContent).toContain('Ahmad');
  });

  it('reloads the current page after a delete', async () => {
    api.list.and.returnValue(of(page([quote(1, QuotationStatus.Draft), quote(2, QuotationStatus.Sent)], 12)));
    open({ page: '2' });
    api.list.calls.reset();
    await (fixture.componentInstance as unknown as { remove(q: QuotationDto): Promise<void> }).remove(quote(1, QuotationStatus.Draft));
    expect(api.delete).toHaveBeenCalledWith(1);
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(lastQuery().requestParameter.pageNumber).toBe(2);
  });

  it('goes to the previous page when a delete empties the page', async () => {
    api.list.and.returnValue(of(page([quote(11, QuotationStatus.Draft)], 11)));
    open({ page: '2' });
    await (fixture.componentInstance as unknown as { remove(q: QuotationDto): Promise<void> }).remove(quote(11, QuotationStatus.Draft));
    expect(lastQuery().requestParameter.pageNumber).toBe(1);
  });

  it('does not delete when the user cancels', async () => {
    confirm.delete.and.resolveTo(false);
    open();
    await (fixture.componentInstance as unknown as { remove(q: QuotationDto): Promise<void> }).remove(quote(1, QuotationStatus.Draft));
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('keeps the rows on screen when a later request fails', () => {
    open();
    api.list.and.returnValue(throwError(() => new Error('down')));
    (fixture.componentInstance as unknown as { retry(): void }).retry();
    fixture.detectChanges();
    expect(all('tbody tr').length).toBe(1);
    expect(text()).toContain('Q-1');
    expect(fixture.nativeElement.querySelector('app-load-error')).toBeNull();
  });

  it('shows a retry when the first request fails', () => {
    api.list.and.returnValue(throwError(() => new Error('down')));
    open();
    expect(fixture.nativeElement.querySelector('app-load-error')).not.toBeNull();
  });

  it('says nothing matches the filters and clears them', () => {
    api.list.and.returnValue(of(page([])));
    open({ status: 'sent', q: 'x' });
    expect(text()).toContain('office.quotes.noMatches');
    (fixture.componentInstance as unknown as { clearFilters(): void }).clearFilters();
    fixture.detectChanges();
    expect(lastQuery()).toEqual(jasmine.objectContaining({ status: undefined }));
    expect(lastQuery().requestParameter.filter).toBeUndefined();
    expect(text()).toContain('office.quotes.empty');
  });

  it('sends a typed search after a pause', fakeAsync(() => {
    open();
    const input = fixture.nativeElement.querySelector('#quote-search') as HTMLInputElement;
    input.value = 'abc';
    input.dispatchEvent(new Event('input'));
    tick(399);
    expect(lastQuery().requestParameter.filter).toBeUndefined();
    tick(1);
    expect(lastQuery().requestParameter.filter).toBe('abc');
  }));
});

