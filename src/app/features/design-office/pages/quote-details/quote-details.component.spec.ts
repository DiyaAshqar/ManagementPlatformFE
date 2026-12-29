import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ClientDto, GetProjectDto, QuotationDto, QuotationStatus } from '../../../../../nswag/api-client';
import { AttachmentService } from '../../../../shared/services/attachment.service';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { QuotationApiService } from '../../services/quotation-api.service';
import { OfficeQuoteDetailsComponent } from './quote-details.component';

interface DetailsInternals {
  openStatus(status: QuotationStatus): void;
  submitStatus(): void;
  createRevision(): void;
  convert(): Promise<void>;
  note: string;
  pendingStatus(): QuotationStatus | null;
}

describe('OfficeQuoteDetailsComponent', () => {
  let api: jasmine.SpyObj<QuotationApiService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let navigate: jasmine.Spy;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let fixture: ComponentFixture<OfficeQuoteDetailsComponent>;
  const page = () => fixture.componentInstance as unknown as DetailsInternals;
  const el = () => fixture.nativeElement as HTMLElement;
  const actions = () => Array.from(el().querySelectorAll('#quotation-actions [data-status]')).map((b) => b.getAttribute('data-status'));

  const quotation = (status: string, extra: object = {}) => QuotationDto.fromJS({
    id: 7, referenceNumber: 'Q-7', title: 'Villa', status, revisionNumber: 0, clientId: 1,
    quotationDate: '2026-12-19T00:00:00Z',
    financialDetails: { pricingMethod: 'fixedAmount', fixedExternalDesignFee: 1000, subtotal: 1000, totalAmount: 1000, currencyCode: 'JOD' },
    scopes: [{ id: 3, name: 'Design', steps: [{ id: 10, name: 'Concept', displayOrder: 1 }], officeDuties: [{ text: 'Site visit' }] }],
    paymentTerms: [{ id: 4, name: 'Concept', percentage: 100, trigger: 'stageCompletion', quotationScopeStepId: 10, paymentOrder: 1 }],
    ...extra,
  });

  function open(q: QuotationDto, id = '7'): void {
    api.get.and.returnValue(of(q));
    api.revisions.and.returnValue(of([q]));
    params = new BehaviorSubject(convertToParamMap({ id }));
    TestBed.configureTestingModule({
      imports: [OfficeQuoteDetailsComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable() } },
        { provide: QuotationApiService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: AttachmentService, useValue: { getAttachments: () => of([]) } },
        { provide: LookupService, useValue: { clients: () => of([ClientDto.fromJS({ id: 1, contactPerson: 'Ahmad' })]) } },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(OfficeQuoteDetailsComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<QuotationApiService>('QuotationApiService',
      ['get', 'revisions', 'updateStatus', 'createRevision', 'convertToProject', 'pdf']);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['irreversible']);
    confirm.irreversible.and.resolveTo(true);
  });

  it('shows the quotation read-only with its client, steps, duties and linked payment', async () => {
    open(quotation('draft'));
    // The client list loads asynchronously.
    await fixture.whenStable();
    fixture.detectChanges();
    const text = el().textContent ?? '';
    expect(text).toContain('Villa');
    expect(text).toContain('Ahmad');
    expect(text).toContain('Site visit');
    expect(text).toContain('Design · Concept');
    expect(el().querySelector('input, textarea:not(#status-note)')).toBeNull();
  });

  it('offers the status moves that fit a draft', () => {
    open(quotation('draft'));
    expect(actions()).toEqual(['prepared', 'sent']);
    expect(el().querySelector('[data-action="convert"]')).toBeNull();
    expect(el().querySelector('[data-action="revision"]')).toBeNull();
  });

  it('offers the client responses once sent', () => {
    open(quotation('sent'));
    expect(actions()).toEqual(['approved', 'changesRequested', 'rejected', 'expired']);
  });

  it('offers a revision after changes are requested, and convert only when approved', () => {
    open(quotation('changesRequested'));
    expect(actions()).toEqual([]);
    expect(el().querySelector('[data-action="revision"]')).not.toBeNull();
    expect(el().querySelector('[data-action="convert"]')).toBeNull();
  });

  it('sends the client note with a client response and shows the new status', () => {
    open(quotation('sent'));
    // The status endpoint answers without the nested sections, so the page reads the quotation again.
    api.updateStatus.and.returnValue(of(QuotationDto.fromJS({ id: 7, status: 'approved' })));
    api.get.and.returnValue(of(quotation('approved', { clientResponseNote: 'OK by phone' })));
    page().openStatus(QuotationStatus.Approved);
    page().note = ' OK by phone ';
    page().submitStatus();
    fixture.detectChanges();
    expect(api.updateStatus).toHaveBeenCalledWith(7, QuotationStatus.Approved, { clientResponseNote: 'OK by phone' });
    expect(page().pendingStatus()).toBeNull();
    expect(el().querySelector('[data-action="convert"]')).not.toBeNull();
    expect(el().textContent).toContain('OK by phone');
    expect(el().textContent).toContain('Site visit');
  });

  it('sends revision notes when marking as sent', () => {
    open(quotation('draft'));
    api.updateStatus.and.returnValue(of(quotation('sent')));
    page().openStatus(QuotationStatus.Sent);
    page().note = 'Lower fee';
    page().submitStatus();
    expect(api.updateStatus).toHaveBeenCalledWith(7, QuotationStatus.Sent, { revisionNotes: 'Lower fee' });
  });

  it('keeps the dialog open when the backend refuses the move', () => {
    open(quotation('sent'));
    api.updateStatus.and.returnValue(throwError(() => new ApiResponseError('Quotation status transition is not allowed')));
    page().openStatus(QuotationStatus.Rejected);
    page().submitStatus();
    expect(page().pendingStatus()).toBe(QuotationStatus.Rejected);
  });

  it('opens a new revision in the form', () => {
    open(quotation('changesRequested'));
    api.createRevision.and.returnValue(of(quotation('draft', { id: 8, revisionNumber: 1 })));
    page().createRevision();
    expect(navigate).toHaveBeenCalledWith(['/office/quotes', 8]);
  });

  it('converts after confirming and opens the new project', async () => {
    open(quotation('approved'));
    api.convertToProject.and.returnValue(of(GetProjectDto.fromJS({ id: 12 })));
    await page().convert();
    expect(confirm.irreversible).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/office/projects', 12]);
  });

  it('links to the project of a converted quotation instead of converting again', () => {
    open(quotation('approved', { projectId: 23 }));
    expect(el().querySelector('[data-action="convert"]')).toBeNull();
    expect(el().querySelector('[data-state="converted"]')).not.toBeNull();
    expect(el().querySelector('[data-action="open-project"]')).not.toBeNull();
  });

  it('does not convert when the confirm is declined', async () => {
    open(quotation('approved'));
    confirm.irreversible.and.resolveTo(false);
    await page().convert();
    expect(api.convertToProject).not.toHaveBeenCalled();
  });

  it('lists every revision with a PDF for each, and follows the id when one is opened', () => {
    const first = quotation('changesRequested');
    const second = quotation('draft', { id: 8, revisionNumber: 1, referenceNumber: 'Q-7-R1', originalQuotationId: 7 });
    open(first);
    api.revisions.and.returnValue(of([first, second]));
    api.get.and.returnValue(of(second));
    params.next(convertToParamMap({ id: '8' }));
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledWith(8);
    expect(el().querySelectorAll('#quotation-revisions .ev').length).toBe(2);
    expect(el().querySelector('#quotation-revisions .ev.now')?.textContent).toContain('1');
  });

  it('shows not found for an unknown id', () => {
    api.get.and.returnValue(throwError(() => new ApiResponseError('not found')));
    api.revisions.and.returnValue(of([]));
    params = new BehaviorSubject(convertToParamMap({ id: '999' }));
    TestBed.configureTestingModule({
      imports: [OfficeQuoteDetailsComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable() } },
        { provide: QuotationApiService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: AttachmentService, useValue: { getAttachments: () => of([]) } },
        { provide: LookupService, useValue: { clients: () => of([]) } },
      ],
    });
    fixture = TestBed.createComponent(OfficeQuoteDetailsComponent);
    fixture.detectChanges();
    expect(el().textContent).toContain('office.quotationForm.notFound');
  });
});
