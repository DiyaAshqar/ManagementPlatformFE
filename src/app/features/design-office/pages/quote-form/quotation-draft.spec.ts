import {
  QuotationDto,
  QuotationPaymentTrigger,
  QuotationPricingMethod,
  QuotationStatus,
  QuotationTermType,
  TemplateDto,
} from '../../../../../nswag/api-client';
import {
  QuotationDraft,
  emptyPayment,
  emptyQuotation,
  emptyScope,
  emptyStep,
  emptyTerm,
  errorSections,
  paymentTotal,
  quotationTotals,
  readServerErrors,
  scopeFromTemplate,
  toCommand,
  toDraft,
  toLocalDay,
  validate,
} from './quotation-draft';

/** The DES-CON-26 contract: 2200 m² × 4 JD + interior 2500 = 11,300 JD, paid 50 / 20 / 20 / 10. */
function contract(): QuotationDraft {
  const draft = emptyQuotation(new Date(2026, 11, 19));
  draft.referenceNumber = 'DES-CON-26';
  draft.title = 'Villa design';
  draft.clientId = 4;
  Object.assign(draft.financial, {
    pricingMethod: QuotationPricingMethod.PricePerSquareMeter, pricePerSquareMeter: 4, interiorDesignFee: 2500,
  });
  draft.land.initialBuildingArea = 2200;
  const scope = emptyScope();
  scope.name = 'Design';
  scope.steps = [emptyStep('Concept'), emptyStep('Permit'), emptyStep('Execution')];
  draft.scopes = [scope];
  draft.payments = [50, 20, 20, 10].map((percentage, index) => ({
    ...emptyPayment(),
    name: `P${index + 1}`,
    percentage,
    trigger: index ? QuotationPaymentTrigger.StageCompletion : QuotationPaymentTrigger.Signing,
    stepKey: index ? scope.steps[index - 1].key : null,
  }));
  return draft;
}

describe('quotation draft', () => {
  it('works out the DES-CON-26 totals', () => {
    const draft = contract();
    expect(quotationTotals(draft)).toEqual({ externalDesign: 8800, subtotal: 11300, total: 11300 });
    expect(paymentTotal(draft)).toBe(100);
    expect(validate(draft)).toBeNull();
  });

  it('adds interior design and tax to a fixed fee and takes off the discount', () => {
    const draft = contract();
    Object.assign(draft.financial, {
      pricingMethod: QuotationPricingMethod.FixedAmount, fixedExternalDesignFee: 1000, interiorDesignFee: 200,
      discountAmount: 50, taxAmount: 16.5,
    });
    expect(quotationTotals(draft)).toEqual({ externalDesign: 1000, subtotal: 1200, total: 1166.5 });
  });

  it('links stage payments to new steps by key and sends dates as the same calendar day', () => {
    const body = toCommand(contract()).toJSON();
    const steps = body['scopes'][0].steps;
    expect(steps.map((step: { displayOrder: number }) => step.displayOrder)).toEqual([1, 2, 3]);
    expect(body['paymentTerms'].map((payment: { stepKey?: number }) => payment.stepKey))
      .toEqual([undefined, steps[0].stepKey, steps[1].stepKey, steps[2].stepKey]);
    expect(body['paymentTerms'].map((payment: { paymentOrder: number }) => payment.paymentOrder)).toEqual([1, 2, 3, 4]);
    expect(body['quotationDate']).toBe('2026-12-19T00:00:00.000Z');
    expect(body['status']).toBe(QuotationStatus.Draft);
    // The server works out the area and the totals.
    expect(body['financialDetails']).toEqual(jasmine.objectContaining({
      pricePerSquareMeter: 4, interiorDesignFee: 2500, useFinalAreasAfterApproval: false, currencyCode: 'JOD',
    }));
    expect(Object.keys(body['financialDetails'])).not.toContain('totalAmount');
    expect(body['landInformation'].initialBuildingArea).toBe(2200);
  });

  it('puts client terms before general terms and drops blank office duties', () => {
    const draft = contract();
    const general = { ...emptyTerm(QuotationTermType.GeneralTerm), text: 'General' };
    const client = { ...emptyTerm(QuotationTermType.ClientTerm), text: 'Client' };
    draft.terms = [general, client];
    draft.scopes[0].duties = [{ key: 1, id: 0, text: ' ' }, { key: 2, id: 0, text: 'Drawings' }];
    const body = toCommand(draft).toJSON();
    expect(body['terms'].map((term: { text: string; displayOrder: number }) => `${term.displayOrder}:${term.text}`)).toEqual(['1:Client', '2:General']);
    expect(body['scopes'][0].officeDuties.map((duty: { text: string }) => duty.text)).toEqual(['Drawings']);
  });

  it('reloads a saved quotation unchanged, with its payments still linked to their steps', () => {
    const saved = QuotationDto.fromJS({
      id: 7, referenceNumber: 'Q-7', title: 'T', status: 'draft', revisionNumber: 2, clientId: 4,
      quotationDate: '2026-12-19T00:00:00Z', validUntil: '2027-01-19T00:00:00Z',
      landInformation: { id: 3, plotNumber: '12', landArea: 900 },
      financialDetails: { id: 5, pricingMethod: 'pricePerSquareMeter', pricePerSquareMeter: 4, pricedArea: 2200, interiorDesignFee: 2500, useFinalAreasAfterApproval: true, totalAmount: 11300, currencyCode: 'JOD' },
      scopes: [{ id: 9, name: 'Design', steps: [{ id: 21, name: 'B', displayOrder: 2 }, { id: 20, name: 'A', displayOrder: 1 }], officeDuties: [{ id: 4, text: 'D', displayOrder: 1 }] }],
      terms: [{ id: 1, type: 'generalTerm', text: 'G', displayOrder: 1 }],
      paymentTerms: [
        { id: 2, name: 'Permit', percentage: 50, trigger: 'stageCompletion', quotationScopeStepId: 21, paymentOrder: 2 },
        { id: 1, name: 'Signing', percentage: 50, trigger: 'signing', paymentOrder: 1 },
      ],
    });
    const draft = toDraft(saved);
    expect(draft.quotationDate).toEqual(new Date(2026, 11, 19));
    expect(draft.scopes[0].steps.map((step) => step.name)).toEqual(['A', 'B']);
    expect(draft.payments.map((payment) => payment.name)).toEqual(['Signing', 'Permit']);
    expect(draft.payments[1].stepKey).toBe(draft.scopes[0].steps[1].key);

    const body = toCommand(draft).toJSON();
    expect(body['id']).toBe(7);
    expect(body['revisionNumber']).toBe(2);
    expect(body['quotationDate']).toBe('2026-12-19T00:00:00.000Z');
    expect(body['financialDetails'].useFinalAreasAfterApproval).toBeTrue();
    expect(body['landInformation']).toEqual(jasmine.objectContaining({ id: 3, plotNumber: '12', landArea: 900 }));
    expect(body['scopes'][0].steps.map((step: { id: number }) => step.id)).toEqual([20, 21]);
    expect(body['paymentTerms'][1]).toEqual(jasmine.objectContaining({ id: 2, quotationScopeStepId: 21 }));
    // The backend rejects a stepKey on saved steps and on payments linked to them.
    expect(body['scopes'][0].steps.map((step: { stepKey?: number }) => step.stepKey)).toEqual([undefined, undefined]);
    expect(body['paymentTerms'][1].stepKey).toBeUndefined();
  });

  it('fills a scope from a template as new, editable rows', () => {
    const template = TemplateDto.fromJS({
      id: 1, title: 'Interior',
      templateSteps: [{ id: 5, name: 'Second', displayOrder: 2 }, { id: 4, name: 'First', displayOrder: 1 }],
      templateOfficeDuties: [{ id: 8, duty: 'Site visits' }],
    });
    const scope = scopeFromTemplate(emptyScope(), template);
    expect(scope.name).toBe('Interior');
    expect(scope.steps.map((step) => `${step.id}:${step.name}`)).toEqual(['0:First', '0:Second']);
    expect(scope.duties.map((duty) => duty.text)).toEqual(['Site visits']);
  });

  it('blocks payments that do not add up to exactly 100%', () => {
    const draft = contract();
    draft.payments[3].percentage = 5;
    const errors = validate(draft)!;
    expect(errors.paymentTotal).toBeTrue();
    expect(errorSections(errors)).toEqual(['payments']);
  });

  it('needs the initial building area only for a price per square metre', () => {
    const draft = contract();
    draft.land.initialBuildingArea = null;
    const errors = validate(draft)!;
    expect(errors.initialBuildingArea).toBe('required');
    expect(errorSections(errors)).toEqual(['land']);

    draft.financial.pricingMethod = QuotationPricingMethod.FixedAmount;
    expect(validate(draft)).toBeNull();
  });

  it('flags missing header fields, out-of-range percentages and stage payments without a step', () => {
    const draft = contract();
    draft.title = ' ';
    draft.clientId = null;
    draft.validUntil = new Date(2026, 0, 1);
    draft.payments[0].percentage = 120;
    draft.payments[1].stepKey = null;
    const errors = validate(draft)!;
    expect(errors.title).toBe('required');
    expect(errors.clientId).toBe('required');
    expect(errors.validUntil).toBe('dateOrder');
    expect(errors.payments[draft.payments[0].key].percentage).toBe('range');
    expect(errors.payments[draft.payments[1].key].step).toBe('required');
    expect(errorSections(errors)).toEqual(['header', 'payments']);
  });

  it('reads backend field errors into their sections', () => {
    const problem = { response: JSON.stringify({ errors: { 'PaymentTerms[0].Percentage': ['Too high'], '$.landInformation.landArea': ['Bad'], Title: ['Required'] } }) };
    expect(readServerErrors(problem)).toEqual([
      { section: 'payments', message: 'Too high' },
      { section: 'land', message: 'Bad' },
      { section: 'header', message: 'Required' },
    ]);
    expect(readServerErrors({ response: 'not json' })).toEqual([]);
    expect(readServerErrors({ errors: ['Scopes[0].Name: required'] })).toEqual([{ section: 'scopes', message: 'Scopes[0].Name: required' }]);
  });
});

describe('toLocalDay', () => {
  it('reads the UTC day and treats a date that was never set as empty', () => {
    expect(toLocalDay(new Date('2027-03-01T00:00:00Z'))).toEqual(new Date(2027, 2, 1));
    expect(toLocalDay(new Date('0001-01-01T00:00:00'))).toBeNull();
    expect(toLocalDay(new Date('0001-01-01T00:00:00Z'))).toBeNull();
  });
});
