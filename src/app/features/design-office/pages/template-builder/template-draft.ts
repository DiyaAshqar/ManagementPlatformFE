import {
  SaveTemplateCommand,
  TemplateDto,
  TemplateOfficeDutyDto,
  TemplateStepDto,
  TemplateStepType,
} from '../../../../../nswag/api-client';

/** Limits enforced by the backend validator, which does not say which field failed. */
export const TEXT_MAX_LENGTH = 200;

/** `key` identifies a row on screen; `id` is 0 until the backend has saved it. */
export interface StepDraft {
  key: number;
  id: number;
  name: string;
  type: TemplateStepType;
  claimPercentage: number | null;
  allowSubcontractors: boolean;
  hasAttachments: boolean;
  allowReconciliationFile: boolean;
  returnToStepId: number | null;
}

export interface DutyDraft {
  key: number;
  id: number;
  duty: string;
}

export interface TemplateDraft {
  id: number | null;
  title: string;
  steps: StepDraft[];
  duties: DutyDraft[];
}

export type TextError = 'required' | 'tooLong';

export interface DraftErrors {
  title?: TextError;
  steps: Record<number, { name?: TextError; claimPercentage?: 'range'; returnTo?: 'returnOrder' }>;
  /** Blank office duties, by row key. */
  duties?: Record<number, 'required'>;
  /** The claims of all steps add up to more than 100%. */
  claimTotal?: boolean;
}

let lastKey = 0;
const nextKey = () => ++lastKey;

export function emptyStep(): StepDraft {
  return {
    key: nextKey(),
    id: 0,
    name: '',
    type: TemplateStepType.Design,
    claimPercentage: 0,
    allowSubcontractors: false,
    hasAttachments: false,
    allowReconciliationFile: false,
    returnToStepId: null,
  };
}

export function emptyDuty(): DutyDraft {
  return { key: nextKey(), id: 0, duty: '' };
}

export function emptyTemplate(): TemplateDraft {
  return { id: null, title: '', steps: [emptyStep()], duties: [] };
}

export function toDraft(template: TemplateDto): TemplateDraft {
  const steps = [...(template.templateSteps ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  return {
    id: template.id ?? null,
    title: template.title ?? '',
    steps: steps.map((step) => ({
      key: nextKey(),
      id: step.id ?? 0,
      name: step.name ?? '',
      type: step.type ?? TemplateStepType.Design,
      claimPercentage: step.claimPercentage ?? 0,
      allowSubcontractors: step.allowSubcontractors ?? false,
      hasAttachments: step.hasAttachments ?? false,
      allowReconciliationFile: step.allowReconciliationFile ?? false,
      returnToStepId: step.returnToStepId ?? null,
    })),
    duties: (template.templateOfficeDuties ?? []).map((duty) => ({ key: nextKey(), id: duty.id ?? 0, duty: duty.duty ?? '' })),
  };
}

/** displayOrder follows the order on screen; `validate` stops blank duties, which the backend rejects. */
export function toCommand(draft: TemplateDraft): SaveTemplateCommand {
  return new SaveTemplateCommand({
    id: draft.id ?? undefined,
    title: draft.title.trim(),
    templateSteps: draft.steps.map(({ key: _key, name, claimPercentage, returnToStepId, ...step }, index) => new TemplateStepDto({
      ...step,
      name: name.trim(),
      claimPercentage: claimPercentage ?? 0,
      returnToStepId: returnToStepId ?? undefined,
      displayOrder: index + 1,
    })),
    templateOfficeDuties: draft.duties
      .filter((duty) => duty.duty.trim())
      .map(({ id, duty }) => new TemplateOfficeDutyDto({ id, duty: duty.trim() })),
  });
}

export function claimTotal(draft: TemplateDraft): number {
  const sum = draft.steps.reduce((total, step) => total + (step.claimPercentage ?? 0), 0);
  return Math.round(sum * 100) / 100;
}

/** The saved steps before this one: a stage can only go back. */
export function stepsBefore(draft: TemplateDraft, step: StepDraft): StepDraft[] {
  const index = draft.steps.findIndex((item) => item.key === step.key);
  return draft.steps.slice(0, Math.max(0, index)).filter((item) => item.id);
}

/** Returns null when the template can be sent. */
export function validate(draft: TemplateDraft): DraftErrors | null {
  const errors: DraftErrors = { title: textError(draft.title), steps: {} };
  for (const step of draft.steps) {
    const name = textError(step.name);
    const claim = step.claimPercentage ?? 0;
    const claimPercentage = claim < 0 || claim > 100 ? 'range' : undefined;
    // Moving a step can leave its "return to" step after it.
    const returnsForward = step.returnToStepId != null && !stepsBefore(draft, step).some((item) => item.id === step.returnToStepId);
    if (name || claimPercentage || returnsForward) {
      errors.steps[step.key] = { name, claimPercentage, ...(returnsForward ? { returnTo: 'returnOrder' as const } : {}) };
    }
  }
  const blankDuties = draft.duties.filter((duty) => !duty.duty.trim());
  if (blankDuties.length) errors.duties = Object.fromEntries(blankDuties.map((duty) => [duty.key, 'required' as const]));
  if (claimTotal(draft) > 100) errors.claimTotal = true;
  return errors.title || Object.keys(errors.steps).length || errors.duties || errors.claimTotal ? errors : null;
}

function textError(value: string): TextError | undefined {
  const length = value.trim().length;
  if (!length) return 'required';
  return length > TEXT_MAX_LENGTH ? 'tooLong' : undefined;
}
