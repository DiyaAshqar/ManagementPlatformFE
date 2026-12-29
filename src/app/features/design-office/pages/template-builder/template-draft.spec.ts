import { TemplateDto, TemplateStepType } from '../../../../../nswag/api-client';
import { claimTotal, emptyStep, emptyTemplate, stepsBefore, toCommand, toDraft, validate } from './template-draft';

describe('template draft', () => {
  const saved = TemplateDto.fromJS({
    id: 5, title: 'Architectural',
    templateSteps: [
      { id: 12, displayOrder: 2, name: 'IFC', type: 'licensing', claimPercentage: 33.3, returnToStepId: 11, hasAttachments: true },
      { id: 11, displayOrder: 1, name: 'CD', type: 'design', claimPercentage: 66.7 },
    ],
    templateOfficeDuties: [{ id: 7, duty: 'Site visits' }],
  });

  it('opens steps in display order and sends everything back unchanged', () => {
    const draft = toDraft(saved);
    expect(draft.steps.map((step) => step.name)).toEqual(['CD', 'IFC']);
    expect(claimTotal(draft)).toBe(100);

    const body = JSON.parse(JSON.stringify(toCommand(draft)));
    expect(body.id).toBe(5);
    expect(body.templateSteps[1]).toEqual({
      id: 12, displayOrder: 2, name: 'IFC', type: 'licensing', claimPercentage: 33.3,
      allowSubcontractors: false, hasAttachments: true, allowReconciliationFile: false, returnToStepId: 11,
    });
    expect(body.templateOfficeDuties).toEqual([{ id: 7, duty: 'Site visits' }]);
  });

  it('numbers steps by their position and drops blank duties', () => {
    const draft = emptyTemplate();
    draft.title = '  New  ';
    draft.steps = [{ ...emptyStep(), name: 'B' }, { ...emptyStep(), name: 'A', type: TemplateStepType.Execution }];
    draft.duties = [{ key: 1, id: 0, duty: '  ' }, { key: 2, id: 0, duty: ' Keep ' }];
    const command = toCommand(draft);
    expect(command.id).toBeUndefined();
    expect(command.title).toBe('New');
    expect(command.templateSteps!.map((step) => [step.name, step.displayOrder])).toEqual([['B', 1], ['A', 2]]);
    expect(command.templateOfficeDuties!.map((duty) => duty.duty)).toEqual(['Keep']);
  });

  it('points at the field that breaks a backend rule', () => {
    const draft = emptyTemplate();
    const [step] = draft.steps;
    expect(validate(draft)).toEqual({ title: 'required', steps: { [step.key]: { name: 'required', claimPercentage: undefined } } });

    draft.title = 'x'.repeat(201);
    draft.steps = [{ ...step, name: 'x'.repeat(200), claimPercentage: 101 }];
    expect(validate(draft)).toEqual({ title: 'tooLong', steps: { [step.key]: { name: undefined, claimPercentage: 'range' } }, claimTotal: true });

    draft.title = 'ok';
    draft.steps = [];
    expect(validate(draft)).toBeNull();
  });

  it('stops claims above 100%, blank duties and a return to a later step', () => {
    const draft = toDraft(saved);
    expect(validate(draft)).toBeNull();
    draft.steps[0].claimPercentage = 70;
    expect(validate(draft)?.claimTotal).toBeTrue();

    draft.steps[0].claimPercentage = 60;
    draft.duties.push({ key: 99, id: 0, duty: '  ' });
    expect(validate(draft)?.duties).toEqual({ 99: 'required' });

    draft.duties.pop();
    // IFC returns to CD, so it cannot come first.
    draft.steps.reverse();
    expect(validate(draft)?.steps[draft.steps[0].key].returnTo).toBe('returnOrder');
    expect(stepsBefore(draft, draft.steps[0])).toEqual([]);
    expect(stepsBefore(draft, draft.steps[1]).map((step) => step.name)).toEqual(['IFC']);
  });
});
