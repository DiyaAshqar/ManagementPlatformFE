import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, throwError } from 'rxjs';

import { ClaimAdjustmentDto, ClaimAdjustmentType, ClaimDetailsDto, ClaimDto } from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { PdfService } from '../../../../shared/services/pdf.service';
import { ClaimApiService } from '../../services/claim-api.service';
import { AdjustmentForm, OfficeClaimDetailsComponent, adjustmentEffect, canCancelClaim, canSendClaim, isNotFound, validateAdjustment } from './claim-details.component';

interface DetailsInternals {
  openAdjustment(): void;
  patchAdjustment(patch: Partial<AdjustmentForm>): void;
  editAdjustment(item: ClaimAdjustmentDto): void;
  deleteAdjustment(item: ClaimAdjustmentDto): Promise<void>;
  saveAdjustment(): void;
  adjustment(): AdjustmentForm | null;
  errors(): Record<string, string[]>;
  openDueDate(): void;
  setDueDate(day: Date | null): void;
  saveDueDate(): void;
  dueDate(): Date | null | undefined;
  downloadPdf(): void;
  send(): void;
  cancelClaim(): Promise<void>;
  recordPayment(): void;
  onPaymentSaved(): void;
  payment(): unknown;
}

describe('claim adjustment rules', () => {
  it('needs a type, a non-zero amount and a note', () => {
    expect(Object.keys(validateAdjustment({ type: null, amount: 0, note: ' ' }))).toEqual(['type', 'amount', 'note']);
    expect(validateAdjustment({ type: ClaimAdjustmentType.AreaDifference, amount: -5, note: 'x' })).toEqual({});
  });

  it('takes a positive discount off the claim', () => {
    expect(Object.keys(validateAdjustment({ type: ClaimAdjustmentType.Discount, amount: -5, note: 'x' }))).toEqual(['amount']);
    expect(adjustmentEffect(ClaimAdjustmentType.Discount, 100)).toBe(-100);
    expect(adjustmentEffect(ClaimAdjustmentType.ChangeOrder, 40)).toBe(40);
  });

  it('sends a due or overdue claim once, and cancels one without payments', () => {
    const claim = (data: object) => ClaimDetailsDto.fromJS(data);
    expect(canSendClaim(claim({ status: 'due' }))).toBeTrue();
    expect(canSendClaim(claim({ status: 'overdue', sentAt: '2026-12-22T00:00:00Z' }))).toBeFalse();
    expect(canSendClaim(claim({ status: 'scheduled' }))).toBeFalse();
    expect(canCancelClaim(claim({ status: 'scheduled', paidAmount: 0 }))).toBeTrue();
    expect(canCancelClaim(claim({ status: 'overdue', paidAmount: 2 }))).toBeFalse();
    expect(canCancelClaim(claim({ status: 'cancelled', paidAmount: 0 }))).toBeFalse();
  });

  it('counts a 404 as a missing claim', () => {
    expect(isNotFound({ status: 404 })).toBeTrue();
    expect(isNotFound({ status: 500 })).toBeFalse();
  });
});

describe('OfficeClaimDetailsComponent', () => {
  let api: jasmine.SpyObj<ClaimApiService>;
  let pdf: jasmine.SpyObj<PdfService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let fixture: ComponentFixture<OfficeClaimDetailsComponent>;
  const page = () => fixture.componentInstance as unknown as DetailsInternals;
  const el = () => fixture.nativeElement as HTMLElement;
  const field = (name: string) => el().querySelector(`[data-field="${name}"]`)?.textContent?.trim();

  const claim = (amount = 2155) => ClaimDetailsDto.fromJS({
    id: 3, number: 'CL-0003', status: 'scheduled', type: 'scheduledPayment', projectId: 8, clientId: 1, projectTitle: 'Villa',
    projectScopeStepId: 5, projectScopeStepName: 'Permit', amount, paidAmount: 0, remainingAmount: amount, dueDate: '2026-12-30T00:00:00Z',
    adjustments: [{ id: 1, type: 'discount', amount: 100, note: 'TEST' }, { id: 2, type: 'areaDifference', amount: -5, note: 'x' }],
    timeline: [{ event: 'claimCreated', date: '2026-12-19T10:00:00Z' }, { event: 'somethingNew', date: '2026-12-20T10:00:00Z' }],
  });

  function open(claim$ = of(claim())): void {
    api.get.and.returnValue(claim$);
    TestBed.configureTestingModule({
      imports: [OfficeClaimDetailsComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: '3' })) } },
        { provide: ClaimApiService, useValue: api },
        { provide: PdfService, useValue: pdf },
        { provide: ConfirmService, useValue: confirm },
      ],
    });
    fixture = TestBed.createComponent(OfficeClaimDetailsComponent);
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ClaimApiService>('ClaimApiService', ['get', 'addAdjustment', 'updateAdjustment', 'deleteAdjustment', 'updateDueDate', 'pdf', 'send', 'cancel']);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['irreversible']);
    pdf = jasmine.createSpyObj<PdfService>('PdfService', ['download', 'isBusy']);
    pdf.isBusy.and.returnValue(false);
  });

  it('shows the claim, its stage, adjustments and timeline', () => {
    open();
    expect(el().querySelector('.claim-title')?.textContent).toContain('CL-0003');
    expect(field('stage')).toBe('Permit');
    expect(field('amount')).toContain('2,155');
    expect(Array.from(el().querySelectorAll('[data-adjustment]')).length).toBe(2);
    const events = Array.from(el().querySelectorAll('.claim-timeline li')).map((li) => li.textContent);
    expect(events[0]).toContain('something New');
  });

  it('shows no remaining amount on a cancelled claim', () => {
    open(of(ClaimDetailsDto.fromJS({ ...claim().toJSON(), status: 'cancelled' })));
    expect(el().textContent?.match(/2,155/g)?.length).toBe(1);
  });

  it('shows stage-triggered claim due and due-date edits as separate timeline events', () => {
    open(of(ClaimDetailsDto.fromJS({ ...claim().toJSON(), timeline: [
      { event: 'claimDue', date: '2026-12-19T10:00:00Z' },
      { event: 'claimDueDateChanged', date: '2026-12-20T10:00:00Z' },
    ] })));
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      office: { claimDetails: { events: { claimDue: 'Became due', claimDueDateChanged: 'Due date changed' } } },
    });
    translate.use('en').subscribe();
    fixture.detectChanges();

    expect(el().querySelector('.claim-timeline')?.textContent).toContain('Became due');
    expect(el().querySelector('.claim-timeline')?.textContent).toContain('Due date changed');
  });

  it('explains the amount only once the adjustment type is known', () => {
    open();
    page().openAdjustment();
    fixture.detectChanges();
    expect(document.querySelector('[data-field="amount-hint"]')).toBeNull();
  });

  it('shows not found for an unknown claim', () => {
    open(throwError(() => ({ status: 404 })));
    expect(el().querySelector('[data-state="not-found"]')).not.toBeNull();
  });

  it('shows a retry when the claim cannot load', () => {
    open(throwError(() => ({ status: 500 })));
    expect(el().querySelector('app-load-error')).not.toBeNull();
  });

  it('adds an adjustment and reads the claim again', () => {
    open();
    api.addAdjustment.and.returnValue(of<never>({} as never));
    page().openAdjustment();
    page().saveAdjustment();
    expect(Object.keys(page().errors())).toEqual(['type', 'amount', 'note']);
    page().patchAdjustment({ type: ClaimAdjustmentType.ChangeOrder, amount: 40, note: ' change ' });
    api.get.and.returnValue(of(claim(2195)));
    page().saveAdjustment();
    const [id, command] = api.addAdjustment.calls.mostRecent().args;
    expect(id).toBe(3);
    expect(command).toEqual(jasmine.objectContaining({ type: ClaimAdjustmentType.ChangeOrder, amount: 40, note: 'change' }));
    expect(page().adjustment()).toBeNull();
    fixture.detectChanges();
    expect(field('amount')).toContain('2,195');
  });

  it('edits a saved adjustment', () => {
    open();
    api.updateAdjustment.and.returnValue(of(new ClaimAdjustmentDto({ id: 1 })));
    (el().querySelector('[data-adjustment="1"] [data-action="edit-adjustment"] button') as HTMLButtonElement).click();
    expect(page().adjustment()).toEqual({ id: 1, type: ClaimAdjustmentType.Discount, amount: 100, note: 'TEST' });
    page().patchAdjustment({ amount: 150 });
    const calls = api.get.calls.count();
    page().saveAdjustment();
    const [claimId, id, command] = api.updateAdjustment.calls.mostRecent().args;
    expect([claimId, id]).toEqual([3, 1]);
    expect(command.toJSON()).toEqual({ type: 'discount', amount: 150, note: 'TEST' });
    expect(api.addAdjustment).not.toHaveBeenCalled();
    expect(page().adjustment()).toBeNull();
    expect(api.get.calls.count()).toBe(calls + 1);
  });

  it('deletes an adjustment only after confirmation, then reads the claim again', async () => {
    open();
    const item = claim().adjustments![0];
    api.deleteAdjustment.and.returnValue(of(item));
    confirm.irreversible.and.resolveTo(false);
    await page().deleteAdjustment(item);
    expect(api.deleteAdjustment).not.toHaveBeenCalled();
    confirm.irreversible.and.resolveTo(true);
    const calls = api.get.calls.count();
    await page().deleteAdjustment(item);
    expect(api.deleteAdjustment).toHaveBeenCalledOnceWith(3, 1);
    expect(api.get.calls.count()).toBe(calls + 1);
  });

  it('does not change the adjustments of a closed claim', () => {
    open(of(ClaimDetailsDto.fromJS({ ...claim().toJSON(), status: 'paid' })));
    expect(el().querySelectorAll('[data-adjustment]').length).toBe(2);
    expect(el().querySelector('[data-action="edit-adjustment"]')).toBeNull();
    expect(el().querySelector('[data-action="delete-adjustment"]')).toBeNull();
  });

  it('changes the due date', () => {
    open();
    api.updateDueDate.and.returnValue(of(ClaimDto.fromJS({ id: 3 })));
    page().openDueDate();
    expect(page().dueDate()?.getDate()).toBe(30);
    page().setDueDate(null);
    page().saveDueDate();
    expect(api.updateDueDate).not.toHaveBeenCalled();
    page().setDueDate(new Date(2026, 11, 31));
    page().saveDueDate();
    expect(api.updateDueDate.calls.mostRecent().args[1].getDate()).toBe(31);
    expect(page().dueDate()).toBeUndefined();
  });

  it('records a payment filled from the claim, then reads the claim again', () => {
    open();
    page().recordPayment();
    expect(page().payment()).toEqual({ clientId: 1, projectId: 8, claimId: 3, amount: 2155 });
    const calls = api.get.calls.count();
    page().onPaymentSaved();
    expect(page().payment()).toBeNull();
    expect(api.get.calls.count()).toBe(calls + 1);
  });

  it('marks a due claim as sent and reads it again', () => {
    const due = ClaimDetailsDto.fromJS({ ...claim().toJSON(), status: 'due' });
    open(of(due));
    api.send.and.returnValue(of(ClaimDto.fromJS({ id: 3 })));
    api.get.and.returnValue(of(ClaimDetailsDto.fromJS({ ...due.toJSON(), status: 'sent', sentAt: '2026-12-22T10:00:00Z' })));
    (el().querySelector('[data-action="send-claim"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.send).toHaveBeenCalledOnceWith(3);
    expect(el().querySelector('[data-action="send-claim"]')).toBeNull();
  });

  it('cancels a claim only after confirmation', async () => {
    open();
    api.cancel.and.returnValue(of(ClaimDto.fromJS({ id: 3 })));
    confirm.irreversible.and.resolveTo(false);
    await page().cancelClaim();
    expect(api.cancel).not.toHaveBeenCalled();
    confirm.irreversible.and.resolveTo(true);
    await page().cancelClaim();
    expect(api.cancel).toHaveBeenCalledOnceWith(3);
  });

  it('downloads the PDF under the claim number', () => {
    open();
    api.pdf.and.returnValue(of<never>({} as never));
    page().downloadPdf();
    expect(pdf.download.calls.mostRecent().args[0]).toBe('claim-3');
    expect(pdf.download.calls.mostRecent().args[2]).toBe('CL-0003');
  });
});
