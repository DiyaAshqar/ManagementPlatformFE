import {
  ClaimAdjustmentType,
  ClaimStatus,
  ClaimType,
  EngineeringType,
  ProjectScopeStepStatus,
  ProjectStatusSubTask,
  ProjectStatus,
  ProjectType,
  QuotationPaymentTrigger,
  QuotationPricingMethod,
  QuotationStatus,
  QuotationTermType,
  Responsibility,
  TemplateStepType,
} from '../../../nswag/api-client';

/**
 * Every value of each business enum, taken from the generated client so a
 * backend change shows up here. Labels live under `business.enums.<name>.<value>`.
 */
export const BUSINESS_ENUMS = {
  quotationStatus: Object.values(QuotationStatus),
  quotationPaymentTrigger: Object.values(QuotationPaymentTrigger),
  quotationPricingMethod: Object.values(QuotationPricingMethod),
  quotationTermType: Object.values(QuotationTermType),
  templateStepType: Object.values(TemplateStepType),
  projectType: Object.values(ProjectType),
  projectScopeStepStatus: Object.values(ProjectScopeStepStatus),
  projectStatusSubTask: Object.values(ProjectStatusSubTask),
  projectStatus: Object.values(ProjectStatus),
  claimStatus: Object.values(ClaimStatus),
  claimType: Object.values(ClaimType),
  claimAdjustmentType: Object.values(ClaimAdjustmentType),
  responsibility: Object.values(Responsibility),
  engineeringType: Object.values(EngineeringType),
} as const;

export type BusinessEnumName = keyof typeof BUSINESS_ENUMS;

/** String union of an enum's wire values, e.g. `'draft' | 'sent' | …`. */
export type BusinessEnumValue<N extends BusinessEnumName> = `${(typeof BUSINESS_ENUMS)[N][number]}`;

export function businessEnumLabelKey(name: BusinessEnumName, value: string): string {
  return `business.enums.${name}.${value}`;
}

export type StatusTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'muted';
export type StatusEnumName = 'quotationStatus' | 'claimStatus' | 'projectScopeStepStatus' | 'projectStatus';

/** Typed per enum, so a status added by the backend fails the build until it gets a colour. */
export const STATUS_TONES: { readonly [N in StatusEnumName]: Readonly<Record<BusinessEnumValue<N>, StatusTone>> } = {
  quotationStatus: {
    draft: 'neutral',
    prepared: 'neutral',
    sent: 'info',
    changesRequested: 'warning',
    approved: 'success',
    rejected: 'danger',
    expired: 'muted',
    superseded: 'muted',
  },
  claimStatus: {
    scheduled: 'neutral',
    sent: 'info',
    due: 'warning',
    partiallyPaid: 'warning',
    paid: 'success',
    overdue: 'danger',
    cancelled: 'muted',
  },
  projectScopeStepStatus: {
    notStarted: 'neutral',
    inProgress: 'info',
    completed: 'success',
    onHold: 'warning',
  },
  projectStatus: {
    toDO: 'neutral',
    inProgress: 'info',
    review: 'warning',
    completed: 'success',
  },
};
