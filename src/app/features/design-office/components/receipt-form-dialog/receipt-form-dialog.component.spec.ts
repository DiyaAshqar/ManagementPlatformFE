import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ClaimDto, ClientDto, GetProjectDto, LookupDto, LookupType, ReceiptDto } from '../../../../../nswag/api-client';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { ReceiptApiService } from '../../services/receipt-api.service';
import {
  ReceiptForm, ReceiptFormDialogComponent, ReceiptPrefill, claimRemaining, receiptCommand, validateReceipt,
} from './receipt-form-dialog.component';

interface DialogInternals {
  form(): ReceiptForm;
  patch(patch: Partial<ReceiptForm>): void;
  save(): void;
  errors(): Record<string, string[]>;
  message(): string | null;
  claimOptions(): { value: number; label: string }[];
  methodOptions(): { value: number; label: string }[];
  overpaid(): boolean;
}

const filled: ReceiptForm = {
  clientId: 1, projectId: 8, claimId: 4, amount: 300, date: new Date(2026, 11, 21), paymentMethodId: 3,
  paymentReference: ' CHQ-1 ', dueDate: new Date(2027, 0, 15), notes: '  ',
};

describe('receipt form rules', () => {
  it('needs the client, project, an amount above 0, the date and the payment method', () => {
    expect(validateReceipt(filled)).toEqual({});
    const empty = { ...filled, clientId: null, projectId: null, amount: 0, date: null, paymentMethodId: null };
    expect(Object.keys(validateReceipt(empty))).toEqual(['clientid', 'projectid', 'amount', 'date', 'paymentmethodid']);
  });

  it('sends the picked days as UTC midnight and leaves out empty text', () => {
    const command = receiptCommand(filled);
    expect(command.date!.toISOString()).toBe('2026-12-21T00:00:00.000Z');
    expect(command.dueDate!.toISOString()).toBe('2027-01-15T00:00:00.000Z');
    expect(command.paymentReference).toBe('CHQ-1');
    expect(command.notes).toBeUndefined();
    expect(receiptCommand({ ...filled, claimId: null, dueDate: null }).claimId).toBeUndefined();
  });

  it('works out what a claim still needs', () => {
    expect(claimRemaining(ClaimDto.fromJS({ amount: 500, paidAmount: 200 }))).toBe(300);
    expect(claimRemaining(undefined)).toBe(0);
  });
});

describe('ReceiptFormDialogComponent', () => {
  let receipts: jasmine.SpyObj<ReceiptApiService>;
  let fixture: ComponentFixture<ReceiptFormDialogComponent>;
  const dialog = () => fixture.componentInstance as unknown as DialogInternals;
  const claims = [
    ClaimDto.fromJS({ id: 4, number: 'CL-0004', status: 'partiallyPaid', amount: 500, paidAmount: 200 }),
    ClaimDto.fromJS({ id: 2, number: 'CL-0002', status: 'scheduled', amount: 3390, paidAmount: 0 }),
    ClaimDto.fromJS({ id: 6, number: 'CL-0006', status: 'paid', amount: 100, paidAmount: 100 }),
  ];

  async function open(prefill: ReceiptPrefill): Promise<void> {
    receipts = jasmine.createSpyObj<ReceiptApiService>('ReceiptApiService', ['create']);
    TestBed.configureTestingModule({
      imports: [ReceiptFormDialogComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        { provide: ReceiptApiService, useValue: receipts },
        { provide: ClaimApiService, useValue: { list: () => of({ page: { items: claims }, summary: {} }) } },
        {
          provide: OfficeProjectApiService,
          useValue: { list: () => of({ items: [GetProjectDto.fromJS({ id: 8, clientId: 1, title: 'Villa' }), GetProjectDto.fromJS({ id: 9, clientId: 2, title: 'Shop' })] }) },
        },
        {
          provide: LookupService,
          useValue: {
            clients: () => of([ClientDto.fromJS({ id: 1, representerName: 'Ethan' }), ClientDto.fromJS({ id: 2, representerName: 'Yahya' })]),
            get: () => of({ [LookupType.PaymentMethod]: [
              LookupDto.fromJS({ id: 1, name: 'Monthly Fees' }),
              LookupDto.fromJS({ id: 3, name: 'Cheque' }),
            ] }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ReceiptFormDialogComponent);
    fixture.componentRef.setInput('prefill', prefill);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('starts from the claim and lists only open claims', async () => {
    await open({ clientId: 1, projectId: 8, claimId: 4, amount: 300 });
    expect(dialog().form()).toEqual(jasmine.objectContaining({ clientId: 1, projectId: 8, claimId: 4, amount: 300 }));
    expect(dialog().claimOptions().map((option) => option.value)).toEqual([4]);
  });

  it('takes the client from a given project', async () => {
    await open({ projectId: 9 });
    expect(dialog().form().clientId).toBe(2);
  });

  it('omits Monthly Fees from the receipt payment methods', async () => {
    await open({});
    expect(dialog().methodOptions()).toEqual([{ value: 3, label: 'Cheque' }]);
  });

  it('warns, without blocking, when the amount is more than the claim needs', async () => {
    await open({ clientId: 1, projectId: 8, claimId: 4, amount: 300 });
    expect(dialog().overpaid()).toBeFalse();
    dialog().patch({ amount: 400 });
    expect(dialog().overpaid()).toBeTrue();
    receipts.create.and.returnValue(of(ReceiptDto.fromJS({ id: 5 })));
    dialog().patch({ paymentMethodId: 3 });
    dialog().save();
    expect(receipts.create).toHaveBeenCalled();
  });

  it('fills the amount from the picked claim and clears the claim when the project changes', async () => {
    await open({ clientId: 1, projectId: 8 });
    dialog().patch({ claimId: 4 });
    expect(dialog().form().amount).toBe(300);
    dialog().patch({ projectId: 9 });
    expect(dialog().form().claimId).toBeNull();
    expect(dialog().form().clientId).toBe(2);
  });

  it('shows the errors and the server message', async () => {
    await open({});
    dialog().save();
    expect(Object.keys(dialog().errors())).toEqual(['clientid', 'projectid', 'amount', 'paymentmethodid']);
    receipts.create.and.returnValue(throwError(() => ({ status: 400, response: JSON.stringify({ succeeded: false, message: 'Receipt amount must be greater than zero' }) })));
    dialog().patch({ clientId: 1, projectId: 8, amount: 5, paymentMethodId: 3 });
    dialog().save();
    expect(dialog().message()).toBe('Receipt amount must be greater than zero');
  });
});
