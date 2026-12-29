import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { ClientDto, CreateQuotationCommand, QuotationDto, TemplateDto } from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { QuotationApiService } from '../../services/quotation-api.service';
import { TemplateApiService } from '../../services/template-api.service';
import { QuotationDraft } from './quotation-draft';
import { OfficeQuoteFormComponent } from './quote-form.component';

interface FormInternals {
  draft: QuotationDraft | null;
  save(): void;
  addScope(): void;
  addPayment(): void;
  applyTemplate(scope: QuotationDraft['scopes'][number], id: number): void;
  hasUnsavedChanges(): boolean;
  canLeave(): Promise<boolean>;
  locked: boolean;
}

describe('OfficeQuoteFormComponent', () => {
  let api: jasmine.SpyObj<QuotationApiService>;
  let templates: jasmine.SpyObj<TemplateApiService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let navigate: jasmine.Spy;
  let fixture: ComponentFixture<OfficeQuoteFormComponent>;
  const form = () => fixture.componentInstance as unknown as FormInternals;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const sent = () => (api.save.calls.mostRecent().args[0] as CreateQuotationCommand).toJSON();

  const saved = (status = 'draft') => QuotationDto.fromJS({
    id: 7, referenceNumber: 'Q-7', title: 'Villa', status, revisionNumber: 1, clientId: 1,
    quotationDate: '2026-12-19T00:00:00Z',
    financialDetails: { id: 2, pricingMethod: 'fixedAmount', fixedExternalDesignFee: 1000, currencyCode: 'JOD' },
    scopes: [{ id: 3, name: 'Design', steps: [{ id: 10, name: 'Concept', displayOrder: 1 }] }],
    paymentTerms: [{ id: 4, name: 'Concept', percentage: 100, trigger: 'stageCompletion', quotationScopeStepId: 10, paymentOrder: 1 }],
  });

  function open(id: string | null): void {
    TestBed.configureTestingModule({
      imports: [OfficeQuoteFormComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(id ? { id } : {}) } } },
        { provide: QuotationApiService, useValue: api },
        { provide: TemplateApiService, useValue: templates },
        { provide: ConfirmService, useValue: confirm },
        {
          provide: LookupService,
          useValue: { clients: () => of([ClientDto.fromJS({ id: 1, contactPerson: 'Ahmad' })]), get: () => of({ currency: [{ id: 1, name: 'JOD' }] }) },
        },
      ],
    });
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(OfficeQuoteFormComponent);
    fixture.detectChanges();
  }

  /** Fills in what a new quotation needs, with one payment of 100%. */
  function fillNew(): void {
    const draft = form().draft!;
    draft.referenceNumber = 'Q-1';
    draft.title = 'New villa';
    draft.clientId = 1;
    draft.land.initialBuildingArea = 200;
    form().addPayment();
    Object.assign(draft.payments[0], { name: 'Signing', percentage: 100 });
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<QuotationApiService>('QuotationApiService', ['get', 'save']);
    api.get.and.returnValue(of(saved()));
    api.save.and.returnValue(of(true));
    templates = jasmine.createSpyObj<TemplateApiService>('TemplateApiService', ['list', 'get']);
    templates.list.and.returnValue(of([TemplateDto.fromJS({ id: 1, title: 'Interior' })]));
    templates.get.and.returnValue(of(TemplateDto.fromJS({
      id: 1, title: 'Interior', templateSteps: [{ id: 5, name: 'Concept', displayOrder: 1 }, { id: 6, name: 'Permit', displayOrder: 2 }],
      templateOfficeDuties: [{ id: 8, duty: 'Site visits' }],
    })));
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['irreversible']);
    confirm.irreversible.and.resolveTo(false);
  });

  it('creates a quotation and goes back to the list', () => {
    open(null);
    fillNew();
    form().save();
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(sent()).toEqual(jasmine.objectContaining({ referenceNumber: 'Q-1', title: 'New villa', clientId: 1, status: 'draft' }));
    expect(sent()['id']).toBeUndefined();
    expect(navigate).toHaveBeenCalledWith(['/office/quotes']);
  });

  it('blocks the save with a message when payments do not add up to 100%', () => {
    open(null);
    fillNew();
    form().draft!.payments[0].percentage = 90;
    form().save();
    fixture.detectChanges();
    expect(api.save).not.toHaveBeenCalled();
    expect(text()).toContain('office.quotationForm.errors.paymentTotal');
  });

  it('asks for the initial building area when the price is per square metre', () => {
    open(null);
    fillNew();
    form().draft!.land.initialBuildingArea = null;
    form().save();
    fixture.detectChanges();
    expect(api.save).not.toHaveBeenCalled();
    expect((fixture.nativeElement.querySelector('#quotation-land') as HTMLElement).textContent).toContain('office.quotationForm.errors.initialArea');
  });

  it('fills a scope from a template and keeps its steps editable and linkable', () => {
    open(null);
    form().addScope();
    const scope = form().draft!.scopes[0];
    form().applyTemplate(scope, 1);
    fixture.detectChanges();
    expect(templates.get).toHaveBeenCalledWith(1);
    expect(scope.name).toBe('Interior');
    expect(scope.steps.map((step) => step.name)).toEqual(['Concept', 'Permit']);
    expect(scope.duties.map((duty) => duty.text)).toEqual(['Site visits']);
    const inputs = Array.from(fixture.nativeElement.querySelectorAll('[aria-label="office.quotationForm.stepName"]')) as HTMLInputElement[];
    expect(inputs.length).toBe(2);
    expect(inputs.every((input) => !input.disabled)).toBeTrue();
  });

  it('recalculates the total as soon as a price changes', () => {
    open('7');
    const total = () => (fixture.nativeElement.querySelector('[data-total="total"]') as HTMLElement).textContent;
    expect(total()).toContain('1,000.000');
    form().draft!.financial.interiorDesignFee = 250;
    fixture.detectChanges();
    expect(total()).toContain('1,250.000');
  });

  it('loads a quotation, saves it back with its ids and reloads it', () => {
    open('7');
    expect(api.get).toHaveBeenCalledWith(7);
    expect(form().hasUnsavedChanges()).toBeFalse();
    form().draft!.title = 'Villa 2';
    expect(form().hasUnsavedChanges()).toBeTrue();
    form().save();
    expect(sent()).toEqual(jasmine.objectContaining({ id: 7, title: 'Villa 2', revisionNumber: 1 }));
    expect(sent()['paymentTerms'][0]).toEqual(jasmine.objectContaining({ id: 4, quotationScopeStepId: 10 }));
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(form().hasUnsavedChanges()).toBeFalse();
  });

  it('disables Save while the request is running', () => {
    open('7');
    const response = new Subject<boolean>();
    api.save.and.returnValue(response);
    form().save();
    form().save();
    expect(api.save).toHaveBeenCalledTimes(1);
    response.next(true);
    response.complete();
  });

  it('opens a quotation that is no longer a draft read-only', () => {
    api.get.and.returnValue(of(saved('sent')));
    open('7');
    expect(form().locked).toBeTrue();
    expect(text()).toContain('office.quotationForm.locked');
    expect(fixture.nativeElement.querySelector('fieldset')!.disabled).toBeTrue();
    form().save();
    expect(api.save).not.toHaveBeenCalled();
    expect(form().hasUnsavedChanges()).toBeFalse();
  });

  it('says the quotation was not found, with a way back', () => {
    api.get.and.returnValue(throwError(() => new ApiResponseError('Quotation not found')));
    open('99');
    expect(text()).toContain('office.quotationForm.notFound');
    expect(fixture.nativeElement.querySelector('[routerLink="/office/quotes"], a[href="/office/quotes"]')).not.toBeNull();
  });

  it('shows backend field errors in their section', () => {
    open(null);
    fillNew();
    api.save.and.returnValue(throwError(() => ({ response: JSON.stringify({ errors: { 'LandInformation.LandArea': ['Too large'] } }) })));
    form().save();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('#quotation-land') as HTMLElement).textContent).toContain('Too large');
  });

  it('asks before leaving with unsaved changes', async () => {
    open('7');
    expect(await form().canLeave()).toBeTrue();
    form().draft!.title = 'Changed';
    expect(await form().canLeave()).toBeFalse();
    expect(confirm.irreversible).toHaveBeenCalled();
  });
});
