import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';

import { ClaimDto, ReceiptDto } from '../../../../../nswag/api-client';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { ClaimApiService } from '../../services/claim-api.service';
import { OfficeProjectApiService } from '../../services/office-project-api.service';
import { ReceiptApiService } from '../../services/receipt-api.service';
import { ReceiptsListComponent, linkedClaimId, receivedTotal } from './receipts-list.component';

interface ListInternals {
  setClient(id: number | null): void;
  remove(receipt: ReceiptDto): Promise<void>;
}

describe('receipts list helpers', () => {
  it('adds up the amounts and reads claimId 0 as on account', () => {
    expect(receivedTotal([ReceiptDto.fromJS({ amount: 200 }), ReceiptDto.fromJS({ amount: 300.5 })])).toBe(500.5);
    expect(linkedClaimId(ReceiptDto.fromJS({ claimId: 0 }))).toBeNull();
    expect(linkedClaimId(ReceiptDto.fromJS({ claimId: 4 }))).toBe(4);
  });
});

describe('ReceiptsListComponent', () => {
  let api: jasmine.SpyObj<ReceiptApiService>;
  let confirm: jasmine.SpyObj<ConfirmService>;
  let fixture: ComponentFixture<ReceiptsListComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const rows = () => Array.from(el().querySelectorAll('[data-receipt]')).map((row) => row.getAttribute('data-receipt'));
  const receipts = [
    ReceiptDto.fromJS({ id: 3, clientName: 'Ethan', projectId: 8, projectName: 'Villa', claimId: 4, amount: 300, paymentMethodName: 'Cheque', date: '2026-12-21T00:00:00Z' }),
    ReceiptDto.fromJS({ id: 1, clientName: 'Ethan', projectId: 8, projectName: 'Villa', claimId: 0, amount: 1, paymentMethodName: 'Cash', date: '2026-12-20T00:00:00Z' }),
  ];

  async function open(projectId: number | null, items = receipts, error = false): Promise<void> {
    api.list.and.returnValue(error ? throwError(() => new Error('down')) : of(items));
    TestBed.configureTestingModule({
      imports: [ReceiptsListComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(), provideRouter([]),
        { provide: ReceiptApiService, useValue: api },
        { provide: ConfirmService, useValue: confirm },
        { provide: ClaimApiService, useValue: { list: () => of({ page: { items: [ClaimDto.fromJS({ id: 4, number: 'CL-0004' })] }, summary: {} }) } },
        { provide: OfficeProjectApiService, useValue: { list: () => of({ items: [] }) } },
        { provide: LookupService, useValue: { clients: () => of([]) } },
      ],
    });
    fixture = TestBed.createComponent(ReceiptsListComponent);
    fixture.componentRef.setInput('projectId', projectId);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<ReceiptApiService>('ReceiptApiService', ['list', 'delete']);
    confirm = jasmine.createSpyObj<ConfirmService>('ConfirmService', ['delete']);
  });

  it('shows the receipts with the claim number, on account and the total', async () => {
    await open(null);
    expect(rows()).toEqual(['3', '1']);
    expect(el().querySelector('[data-receipt="3"] [data-field="claim"]')?.textContent).toContain('CL-0004');
    expect(el().querySelector('[data-receipt="1"] [data-field="claim"]')?.textContent).toContain('office.receipts.onAccountShort');
    expect(el().querySelector('[data-field="total"]')?.textContent).toContain('301');
  });

  it('lists one project without the project filter', async () => {
    await open(8);
    expect(api.list.calls.mostRecent().args[0]).toEqual({ projectId: 8, clientId: null });
    expect(el().querySelector('[data-filter="project"]')).toBeNull();
  });

  it('filters by client', async () => {
    await open(null);
    (fixture.componentInstance as unknown as ListInternals).setClient(2);
    expect(api.list.calls.mostRecent().args[0]).toEqual({ projectId: null, clientId: 2 });
  });

  it('shows the empty state and the load error', async () => {
    await open(8, []);
    expect(el().querySelector('[data-state="empty"]')?.textContent).toContain('office.receipts.empty');
    TestBed.resetTestingModule();
    await open(8, [], true);
    expect(el().querySelector('app-load-error')).not.toBeNull();
  });

  it('deletes only after confirmation, then reloads and tells the page', async () => {
    await open(8);
    let changed = 0;
    fixture.componentInstance.changed.subscribe(() => changed++);
    confirm.delete.and.resolveTo(false);
    await (fixture.componentInstance as unknown as ListInternals).remove(receipts[1]);
    expect(api.delete).not.toHaveBeenCalled();
    confirm.delete.and.resolveTo(true);
    api.delete.and.returnValue(of(undefined));
    const calls = api.list.calls.count();
    await (fixture.componentInstance as unknown as ListInternals).remove(receipts[1]);
    expect(api.delete).toHaveBeenCalledWith(1);
    expect(api.list.calls.count()).toBe(calls + 1);
    expect(changed).toBe(1);
  });
});
