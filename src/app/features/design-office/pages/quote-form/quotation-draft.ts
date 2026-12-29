import {
  CreateQuotationCommand,
  QuotationDto,
  QuotationFinancialDetailsRequestDto,
  QuotationLandInformationDto,
  QuotationPaymentTermRequestDto,
  QuotationPaymentTrigger,
  QuotationPricingMethod,
  QuotationScopeRequestDto,
  QuotationScopeOfficeDutyDto,
  QuotationScopeStepDto,
  QuotationStatus,
  QuotationTermDto,
  QuotationTermType,
  TemplateDto,
} from '../../../../../nswag/api-client';

/**
 * Form model of a quotation. Every row has a `key` that identifies it on screen;
 * `id` is 0 until the backend has saved the row. A payment linked to a stage
 * points at the step's key: sent as `stepKey` while the step is new, and as the
 * step's `quotationScopeStepId` once it is saved (the backend rejects a key on a saved step).
 */
export interface StepDraft { key: number; id: number; name: string }
export interface DutyDraft { key: number; id: number; text: string }
export interface ScopeDraft {
  key: number;
  id: number;
  name: string;
  description: string;
  steps: StepDraft[];
  duties: DutyDraft[];
}
export interface TermDraft { key: number; id: number; type: QuotationTermType; text: string }
export interface PaymentDraft {
  key: number;
  id: number;
  name: string;
  percentage: number | null;
  trigger: QuotationPaymentTrigger;
  /** Key of the linked step, for `stageCompletion`. */
  stepKey: number | null;
  condition: string;
}

export interface LandDraft {
  id: number;
  projectType: string;
  plotNumber: string;
  basinNumber: string;
  basinName: string;
  landsInformation: string;
  subdivisionInformation: string;
  landArea: number | null;
  initialBuildingArea: number | null;
  interiorDesignArea: number | null;
  finalBuildingArea: number | null;
}

export interface FinancialDraft {
  id: number;
  pricingMethod: QuotationPricingMethod;
  pricePerSquareMeter: number | null;
  /** The fixed fee, or the price per m², covers external design and licensing together. */
  fixedExternalDesignFee: number | null;
  /** Price the final building area instead of the initial one once the drawings are approved. */
  useFinalAreasAfterApproval: boolean;
  interiorDesignFee: number | null;
  discountAmount: number | null;
  taxAmount: number | null;
  currencyCode: string;
}

export interface QuotationDraft {
  /** The loaded quotation, so fields this form does not edit are sent back unchanged. */
  source: QuotationDto | null;
  referenceNumber: string;
  title: string;
  /** Calendar days, as local dates for the date pickers. */
  quotationDate: Date | null;
  validUntil: Date | null;
  clientId: number | null;
  internalNotes: string;
  land: LandDraft;
  financial: FinancialDraft;
  scopes: ScopeDraft[];
  terms: TermDraft[];
  payments: PaymentDraft[];
}

export const DEFAULT_CURRENCY = 'JOD';
/** Statuses whose quotation can still be changed. */
export const EDITABLE_STATUSES: readonly (QuotationStatus | undefined)[] = [QuotationStatus.Draft, QuotationStatus.ChangesRequested];

let lastKey = 0;
const nextKey = () => ++lastKey;

const text = (value: string | null | undefined) => value ?? '';
const num = (value: number | null | undefined) => value ?? null;
const byOrder = <T extends { displayOrder?: number }>(items: T[] | undefined) =>
  [...(items ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

/**
 * The API sends calendar days as UTC midnight; the date pickers work with local dates.
 * It also sends 0001-01-01 for a date that was never set: checked before converting,
 * because `new Date(0, …)` means the year 1900.
 */
export function toLocalDay(value: Date | undefined | null): Date | null {
  if (!value || !Number.isFinite(value.getTime()) || value.getUTCFullYear() < 1900) return null;
  return new Date(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
}

/** A picked day sent as UTC midnight, so it is the same day on the server whatever the time zone. */
export function toUtcDay(value: Date | null): Date | undefined {
  if (!value || !Number.isFinite(value.getTime())) return undefined;
  return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
}

export function emptyStep(name = ''): StepDraft { return { key: nextKey(), id: 0, name }; }
export function emptyDuty(value = ''): DutyDraft { return { key: nextKey(), id: 0, text: value }; }
export function emptyTerm(type: QuotationTermType): TermDraft { return { key: nextKey(), id: 0, type, text: '' }; }
export function emptyScope(): ScopeDraft {
  return { key: nextKey(), id: 0, name: '', description: '', steps: [], duties: [] };
}
export function emptyPayment(): PaymentDraft {
  return { key: nextKey(), id: 0, name: '', percentage: null, trigger: QuotationPaymentTrigger.Signing, stepKey: null, condition: '' };
}

export function emptyQuotation(today = new Date()): QuotationDraft {
  return {
    source: null,
    referenceNumber: '',
    title: '',
    quotationDate: new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    validUntil: null,
    clientId: null,
    internalNotes: '',
    land: {
      id: 0, projectType: '', plotNumber: '', basinNumber: '', basinName: '', landsInformation: '', subdivisionInformation: '',
      landArea: null, initialBuildingArea: null, interiorDesignArea: null, finalBuildingArea: null,
    },
    financial: {
      id: 0, pricingMethod: QuotationPricingMethod.PricePerSquareMeter, pricePerSquareMeter: null,
      fixedExternalDesignFee: null, useFinalAreasAfterApproval: false, interiorDesignFee: null,
      discountAmount: null, taxAmount: null, currencyCode: DEFAULT_CURRENCY,
    },
    scopes: [],
    terms: [],
    payments: [],
  };
}

export function toDraft(quotation: QuotationDto): QuotationDraft {
  const land = quotation.landInformation;
  const money = quotation.financialDetails;
  const stepKeys = new Map<number, number>();
  const scopes = (quotation.scopes ?? []).map((scope) => ({
    key: nextKey(),
    id: scope.id ?? 0,
    name: text(scope.name),
    description: text(scope.description),
    steps: byOrder(scope.steps).map((step) => {
      const draft = { key: nextKey(), id: step.id ?? 0, name: text(step.name) };
      if (step.id) stepKeys.set(step.id, draft.key);
      return draft;
    }),
    duties: byOrder(scope.officeDuties).map((duty) => ({ key: nextKey(), id: duty.id ?? 0, text: text(duty.text) })),
  }));
  const empty = emptyQuotation();
  return {
    source: quotation,
    referenceNumber: text(quotation.referenceNumber),
    title: text(quotation.title),
    quotationDate: toLocalDay(quotation.quotationDate),
    validUntil: toLocalDay(quotation.validUntil),
    clientId: quotation.clientId || null,
    internalNotes: text(quotation.internalNotes),
    land: land ? {
      id: land.id ?? 0,
      projectType: text(land.projectType),
      plotNumber: text(land.plotNumber),
      basinNumber: text(land.basinNumber),
      basinName: text(land.basinName),
      landsInformation: text(land.landsInformation),
      subdivisionInformation: text(land.subdivisionInformation),
      landArea: num(land.landArea),
      initialBuildingArea: num(land.initialBuildingArea),
      interiorDesignArea: num(land.interiorDesignArea),
      finalBuildingArea: num(land.finalBuildingArea),
    } : empty.land,
    financial: money ? {
      id: money.id ?? 0,
      pricingMethod: money.pricingMethod ?? QuotationPricingMethod.PricePerSquareMeter,
      pricePerSquareMeter: num(money.pricePerSquareMeter),
      fixedExternalDesignFee: num(money.fixedExternalDesignFee),
      useFinalAreasAfterApproval: money.useFinalAreasAfterApproval ?? false,
      interiorDesignFee: num(money.interiorDesignFee),
      discountAmount: num(money.discountAmount),
      taxAmount: num(money.taxAmount),
      currencyCode: money.currencyCode || DEFAULT_CURRENCY,
    } : empty.financial,
    scopes,
    // Client terms first, then general terms, each in its saved order.
    terms: byOrder(quotation.terms).map((term) => ({
      key: nextKey(), id: term.id ?? 0, type: term.type ?? QuotationTermType.GeneralTerm, text: text(term.text),
    })),
    payments: [...(quotation.paymentTerms ?? [])]
      .sort((a, b) => (a.paymentOrder ?? 0) - (b.paymentOrder ?? 0))
      .map((payment) => ({
        key: nextKey(),
        id: payment.id ?? 0,
        name: text(payment.name),
        percentage: num(payment.percentage),
        trigger: payment.trigger ?? QuotationPaymentTrigger.Signing,
        stepKey: payment.quotationScopeStepId != null ? stepKeys.get(payment.quotationScopeStepId) ?? null : null,
        condition: text(payment.condition),
      })),
  };
}

/** Steps and office duties of a stage template, as new rows of a scope. */
export function scopeFromTemplate(scope: ScopeDraft, template: TemplateDto): ScopeDraft {
  return {
    ...scope,
    name: scope.name.trim() ? scope.name : text(template.title),
    steps: byOrder(template.templateSteps).map((step) => emptyStep(text(step.name))),
    duties: (template.templateOfficeDuties ?? []).map((duty) => emptyDuty(text(duty.duty))),
  };
}

const round3 = (value: number) => Math.round(value * 1000) / 1000;

export interface QuotationTotals {
  externalDesign: number;
  subtotal: number;
  total: number;
}

/**
 * The totals the server works out on save: external design and licensing (initial building area × price,
 * or the fixed fee) + interior, then − discount + tax. They are shown while typing and are not sent.
 */
export function quotationTotals({ financial: f, land }: Pick<QuotationDraft, 'financial' | 'land'>): QuotationTotals {
  const externalDesign = f.pricingMethod === QuotationPricingMethod.PricePerSquareMeter
    ? (f.pricePerSquareMeter ?? 0) * (land.initialBuildingArea ?? 0)
    : f.fixedExternalDesignFee ?? 0;
  const subtotal = externalDesign + (f.interiorDesignFee ?? 0);
  return {
    externalDesign: round3(externalDesign),
    subtotal: round3(subtotal),
    total: round3(subtotal - (f.discountAmount ?? 0) + (f.taxAmount ?? 0)),
  };
}

export function paymentTotal(draft: Pick<QuotationDraft, 'payments'>): number {
  return Math.round(draft.payments.reduce((sum, payment) => sum + (payment.percentage ?? 0), 0) * 100) / 100;
}

/** Steps a payment can wait for: every step of every scope in this quotation. */
export function linkableSteps(draft: Pick<QuotationDraft, 'scopes'>): { key: number; label: string }[] {
  return draft.scopes.flatMap((scope) => scope.steps.map((step) => ({
    key: step.key,
    label: [scope.name.trim(), step.name.trim()].filter(Boolean).join(' · ') || '—',
  })));
}

export function toCommand(draft: QuotationDraft): CreateQuotationCommand {
  const source = draft.source;
  const f = draft.financial;
  const stepIds = new Map(draft.scopes.flatMap((scope) => scope.steps.map((step) => [step.key, step.id] as const)));
  const terms = [
    ...draft.terms.filter((term) => term.type === QuotationTermType.ClientTerm),
    ...draft.terms.filter((term) => term.type !== QuotationTermType.ClientTerm),
  ];
  const id = (value: number) => value || undefined;
  return new CreateQuotationCommand({
    id: source?.id,
    referenceNumber: draft.referenceNumber.trim(),
    quotationDate: toUtcDay(draft.quotationDate)!,
    title: draft.title.trim(),
    status: source?.status ?? QuotationStatus.Draft,
    validUntil: toUtcDay(draft.validUntil),
    clientResponseNote: source?.clientResponseNote,
    revisionNumber: source?.revisionNumber ?? 0,
    revisionDate: source?.revisionDate,
    revisionNotes: source?.revisionNotes,
    originalQuotationId: source?.originalQuotationId,
    clientId: draft.clientId ?? undefined,
    internalNotes: draft.internalNotes.trim() || undefined,
    landInformation: new QuotationLandInformationDto({
      id: id(draft.land.id),
      projectType: draft.land.projectType.trim() || undefined,
      plotNumber: draft.land.plotNumber.trim() || undefined,
      basinNumber: draft.land.basinNumber.trim() || undefined,
      basinName: draft.land.basinName.trim() || undefined,
      landsInformation: draft.land.landsInformation.trim() || undefined,
      subdivisionInformation: draft.land.subdivisionInformation.trim() || undefined,
      landArea: draft.land.landArea ?? undefined,
      initialBuildingArea: draft.land.initialBuildingArea ?? undefined,
      interiorDesignArea: draft.land.interiorDesignArea ?? undefined,
      finalBuildingArea: draft.land.finalBuildingArea ?? undefined,
    }),
    financialDetails: new QuotationFinancialDetailsRequestDto({
      id: id(f.id),
      pricingMethod: f.pricingMethod,
      pricePerSquareMeter: f.pricingMethod === QuotationPricingMethod.PricePerSquareMeter ? f.pricePerSquareMeter ?? 0 : undefined,
      fixedExternalDesignFee: f.pricingMethod === QuotationPricingMethod.FixedAmount ? f.fixedExternalDesignFee ?? 0 : undefined,
      useFinalAreasAfterApproval: f.pricingMethod === QuotationPricingMethod.PricePerSquareMeter && f.useFinalAreasAfterApproval,
      interiorDesignFee: f.interiorDesignFee ?? 0,
      discountAmount: f.discountAmount ?? 0,
      taxAmount: f.taxAmount ?? 0,
      currencyCode: f.currencyCode || DEFAULT_CURRENCY,
    }),
    scopes: draft.scopes.map((scope) => new QuotationScopeRequestDto({
      id: id(scope.id),
      name: scope.name.trim(),
      description: scope.description.trim() || undefined,
      steps: scope.steps.map((step, index) => new QuotationScopeStepDto({
        // A saved step is known by its id; the backend rejects a stepKey on it.
        id: id(step.id), stepKey: step.id ? undefined : step.key, name: step.name.trim(), displayOrder: index + 1,
      })),
      // Blank duty rows are left out.
      officeDuties: scope.duties.filter((duty) => duty.text.trim()).map((duty, index) => new QuotationScopeOfficeDutyDto({
        id: id(duty.id), text: duty.text.trim(), displayOrder: index + 1,
      })),
    })),
    terms: terms.map((term, index) => new QuotationTermDto({
      id: id(term.id), type: term.type, text: term.text.trim(), displayOrder: index + 1,
    })),
    paymentTerms: draft.payments.map((payment, index) => {
      const linked = payment.trigger === QuotationPaymentTrigger.StageCompletion ? payment.stepKey : null;
      const savedStepId = linked != null ? stepIds.get(linked) ?? 0 : 0;
      return new QuotationPaymentTermRequestDto({
        id: id(payment.id),
        name: payment.name.trim(),
        percentage: payment.percentage ?? 0,
        trigger: payment.trigger,
        // A saved step by its id, a new one by the key it is sent with.
        stepKey: linked != null && !savedStepId ? linked : undefined,
        quotationScopeStepId: id(savedStepId),
        condition: payment.condition.trim() || undefined,
        paymentOrder: index + 1,
      });
    }),
    attachments: source?.attachments ?? [],
  });
}

/** Form sections, in page order. */
export type QuotationSection = 'header' | 'land' | 'scopes' | 'financial' | 'terms' | 'payments';
export const QUOTATION_SECTIONS: readonly QuotationSection[] = ['header', 'land', 'scopes', 'financial', 'terms', 'payments'];

export type FieldError = 'required' | 'range' | 'dateOrder';

export interface QuotationErrors {
  referenceNumber?: FieldError;
  title?: FieldError;
  quotationDate?: FieldError;
  validUntil?: FieldError;
  clientId?: FieldError;
  /** By row key. */
  scopes: Record<number, FieldError>;
  steps: Record<number, FieldError>;
  terms: Record<number, FieldError>;
  payments: Record<number, { name?: FieldError; percentage?: FieldError; step?: FieldError }>;
  /** Payment percentages do not add up to 100. */
  paymentTotal?: boolean;
  financial?: FieldError;
  /** A price per square metre needs the initial building area. */
  initialBuildingArea?: FieldError;
}

const blank = (value: string) => !value.trim();
const negative = (value: number | null) => value != null && value < 0;

/** Returns null when the quotation can be sent. */
export function validate(draft: QuotationDraft): QuotationErrors | null {
  const errors: QuotationErrors = { scopes: {}, steps: {}, terms: {}, payments: {} };
  if (blank(draft.referenceNumber)) errors.referenceNumber = 'required';
  if (blank(draft.title)) errors.title = 'required';
  if (!draft.quotationDate) errors.quotationDate = 'required';
  if (!draft.clientId) errors.clientId = 'required';
  if (draft.quotationDate && draft.validUntil && draft.validUntil < draft.quotationDate) errors.validUntil = 'dateOrder';

  for (const scope of draft.scopes) {
    if (blank(scope.name)) errors.scopes[scope.key] = 'required';
    for (const step of scope.steps) if (blank(step.name)) errors.steps[step.key] = 'required';
  }
  for (const term of draft.terms) if (blank(term.text)) errors.terms[term.key] = 'required';

  const f = draft.financial;
  if ([f.pricePerSquareMeter, f.fixedExternalDesignFee, f.interiorDesignFee, f.discountAmount, f.taxAmount]
    .some(negative)) errors.financial = 'range';
  if (f.pricingMethod === QuotationPricingMethod.PricePerSquareMeter && !draft.land.initialBuildingArea) errors.initialBuildingArea = 'required';

  const steps = new Set(linkableSteps(draft).map((step) => step.key));
  for (const payment of draft.payments) {
    const row: QuotationErrors['payments'][number] = {};
    if (blank(payment.name)) row.name = 'required';
    const percentage = payment.percentage;
    if (percentage == null) row.percentage = 'required';
    else if (percentage < 0 || percentage > 100) row.percentage = 'range';
    if (payment.trigger === QuotationPaymentTrigger.StageCompletion && (payment.stepKey == null || !steps.has(payment.stepKey))) {
      row.step = 'required';
    }
    if (row.name || row.percentage || row.step) errors.payments[payment.key] = row;
  }
  if (paymentTotal(draft) !== 100) errors.paymentTotal = true;

  return errorSections(errors).length ? errors : null;
}

/** The sections that hold at least one error, in page order. */
export function errorSections(errors: QuotationErrors | null): QuotationSection[] {
  if (!errors) return [];
  const has = (record: Record<number, unknown>) => Object.keys(record).length > 0;
  const sections: Record<QuotationSection, boolean> = {
    header: !!(errors.referenceNumber || errors.title || errors.quotationDate || errors.validUntil || errors.clientId),
    land: !!errors.initialBuildingArea,
    scopes: has(errors.scopes) || has(errors.steps),
    financial: !!errors.financial,
    terms: has(errors.terms),
    payments: has(errors.payments) || !!errors.paymentTotal,
  };
  return QUOTATION_SECTIONS.filter((section) => sections[section]);
}

/** The section a backend error path belongs to, e.g. "$.paymentTerms[0].percentage" or "PaymentTerms[0].Percentage". */
export function sectionOfPath(path: string): QuotationSection {
  const root = path.replace(/^\$\./, '').split(/[.[]/)[0].toLowerCase();
  switch (root) {
    case 'landinformation': return 'land';
    case 'financialdetails': return 'financial';
    case 'scopes': return 'scopes';
    case 'terms': return 'terms';
    case 'paymentterms': return 'payments';
    default: return 'header';
  }
}

export interface ServerError { section: QuotationSection; message: string }

/**
 * Field errors from a rejected save, whatever shape they come in:
 * `{ errors: { "path": ["message"] } }` (validation problem) or `{ errors: ["message"] }` (envelope).
 */
export function readServerErrors(error: unknown): ServerError[] {
  const candidate = error as { response?: unknown; errors?: unknown } | null;
  let body: unknown = candidate;
  if (typeof candidate?.response === 'string') {
    try { body = JSON.parse(candidate.response); } catch { body = null; }
  }
  const errors = (body as { errors?: unknown } | null)?.errors;
  if (Array.isArray(errors)) {
    return errors.filter((message): message is string => typeof message === 'string')
      .map((message) => ({ section: sectionOfPath(message.split(/[\s:]/)[0]), message }));
  }
  if (errors && typeof errors === 'object') {
    return Object.entries(errors as Record<string, unknown>).flatMap(([path, messages]) =>
      (Array.isArray(messages) ? messages : [messages])
        .filter((message): message is string => typeof message === 'string')
        .map((message) => ({ section: sectionOfPath(path), message })));
  }
  return [];
}
