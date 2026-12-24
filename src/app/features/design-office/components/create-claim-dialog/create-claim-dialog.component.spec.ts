import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ClaimDto, ClaimType, GetProjectDto, QuotationPaymentTermDto } from '../../../../../nswag/api-client';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { QuotationApiService } from '../../services/quotation-api.service';
import { ClaimForm, CreateClaimDialogComponent, claimCommand, validateClaim } from './create-claim-dialog.component';

interface DialogInternals {
  form(): ClaimForm;
  patch(patch: Partial<ClaimForm>): void;
  save(): void;
  errors(): Record<string, string[]>;
  message(): string | null;
  termOptions(): { value: number; label: string }[];
}

const base: ClaimForm = { projectId: 8, type: ClaimType.ScheduledPayment, paymentTermId: 10, stepId: 3, amount: null, dueDate: new Date(2027, 0, 15) };

describe('validateClaim', () => {
  it('needs both the payment term and the stage for a scheduled claim', () => {
    expect(validateClaim(base)).toEqual({});
    expect(Object.keys(validateClaim({ ...base, paymentTermId: null, stepId: null }))).toEqual(['quotationpaymenttermid', 'projectscopestepid']);
  });

  it('needs an amount above 0 for an additional claim, and always a project and a due date', () => {
    const additional = { ...base, type: ClaimType.Additional, paymentTermId: null, stepId: null };
    expect(Object.keys(validateClaim({ ...additional, amount: 0 }))).toEqual(['amount']);
    expect(validateClaim({ ...additional, amount: 120 })).toEqual({});
    expect(Object.keys(validateClaim({ ...additional, amount: 120, projectId: null, dueDate: null }))).toEqual(['projectid', 'duedate']);
  });
});

describe('claimCommand', () => {
  it('sends the term and stage of a scheduled claim, without an amount', () => {
    const command = claimCommand({ ...base, amount: 99 });
    expect(command.quotationPaymentTermId).toBe(10);
    expect(command.projectScopeStepId).toBe(3);
    expect(command.amount).toBeUndefined();
  });

  it('sends only the amount of an additional claim', () => {
    const command = claimCommand({ ...base, type: ClaimType.Additional, amount: 120 });
    expect(command.quotationPaymentTermId).toBeUndefined();
    expect(command.projectScopeStepId).toBeUndefined();
    expect(command.amount).toBe(120);
  });
});

describe('CreateClaimDialogComponent', () => {
  let claims: jasmine.SpyObj<ClaimApiService>;
  let fixture: ComponentFixture<CreateClaimDialogComponent>;
  const dialog = () => fixture.componentInstance as unknown as DialogInternals;

  beforeEach(() => {
    claims = jasmine.createSpyObj<ClaimApiService>('ClaimApiService', ['create']);
    const project = GetProjectDto.fromJS({
      id: 8, quotationId: 4,
      projectScopes: [{ id: 2, name: 'Design', steps: [{ id: 3, name: 'Concept', order: 1 }, { id: 5, name: 'Permit', order: 2 }] }],
    });
    TestBed.configureTestingModule({
      imports: [CreateClaimDialogComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        { provide: ClaimApiService, useValue: claims },
        { provide: OfficeProjectApiService, useValue: { get: () => of(project), list: () => of({ items: [] }) } },
        {
          provide: QuotationApiService,
          useValue: {
            get: () => of({
              paymentTerms: [
                QuotationPaymentTermDto.fromJS({ id: 11, name: 'Permit', percentage: 20, paymentOrder: 2 }),
                QuotationPaymentTermDto.fromJS({ id: 10, name: 'Concept', percentage: 30, paymentOrder: 1 }),
              ],
            }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(CreateClaimDialogComponent);
    fixture.componentRef.setInput('projectId', 8);
    fixture.componentRef.setInput('stageId', 5);
    fixture.detectChanges();
  });

  it('starts on the given project and stage, picks its term and lists the terms in payment order', () => {
    expect(dialog().form().projectId).toBe(8);
    expect(dialog().form().stepId).toBe(5);
    expect(dialog().form().paymentTermId).toBe(11);
    expect(dialog().termOptions().map((option) => option.value)).toEqual([10, 11]);
  });

  it('suggests the stage that shares the picked term name', () => {
    dialog().patch({ stepId: null });
    dialog().patch({ paymentTermId: 10 });
    expect(dialog().form().stepId).toBe(3);
  });

  it('shows the errors and does not save an incomplete claim', () => {
    dialog().patch({ paymentTermId: null });
    dialog().save();
    expect(Object.keys(dialog().errors())).toEqual(['quotationpaymenttermid', 'duedate']);
    expect(claims.create).not.toHaveBeenCalled();
    dialog().patch({ dueDate: new Date(2027, 0, 15) });
    expect(Object.keys(dialog().errors())).toEqual(['quotationpaymenttermid']);
  });

  it('emits the created claim', () => {
    const created = ClaimDto.fromJS({ id: 5, number: 'CL-0005' });
    claims.create.and.returnValue(of(created));
    let emitted: ClaimDto | undefined;
    fixture.componentInstance.created.subscribe((claim) => emitted = claim);
    dialog().patch({ paymentTermId: 11, dueDate: new Date(2027, 0, 15) });
    dialog().save();
    expect(claims.create.calls.mostRecent().args[0].projectScopeStepId).toBe(5);
    expect(emitted).toBe(created);
  });

  it('shows the server message when the claim is refused', () => {
    claims.create.and.returnValue(throwError(() => ({
      status: 400, response: JSON.stringify({ succeeded: false, message: 'A scheduled claim already exists for this payment term' }),
    })));
    dialog().patch({ paymentTermId: 11, dueDate: new Date(2027, 0, 15) });
    dialog().save();
    fixture.detectChanges();
    expect(dialog().message()).toBe('A scheduled claim already exists for this payment term');
  });
});
