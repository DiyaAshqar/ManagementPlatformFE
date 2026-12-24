import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { of } from 'rxjs';

import { CreateExpenseCommand, CurrencyClient, ExpenseStatus, GetExpenseDto, LookupClient } from '../../../../../nswag/api-client';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { AttachmentService } from '../../../../shared/services/attachment.service';
import { MaterialCatalogService } from '../../../../shared/services/material-catalog.service';
import { ExpenseApiService } from '../../services/expense-api.service';
import { ProjectExpenseManagementComponent } from './project-expense-management.component';

describe('Project expense payment status', () => {
  let fixture: ComponentFixture<ProjectExpenseManagementComponent>;
  let page: ProjectExpenseManagementComponent;
  let createOrUpdate: jasmine.Spy<(command: CreateExpenseCommand) => unknown>;

  function selectStatus(status: ExpenseStatus): void {
    fixture.debugElement.query(By.css('p-select[inputId="expense-status"]')).triggerEventHandler('ngModelChange', status);
    fixture.detectChanges();
  }

  function chequeInput(id: 'number' | 'date'): HTMLInputElement | null {
    return fixture.nativeElement.querySelector(`#expense-cheque-${id}`);
  }

  function savedPayload(): Record<string, unknown> {
    return JSON.parse(JSON.stringify(createOrUpdate.calls.mostRecent().args[0]));
  }

  beforeEach(() => {
    createOrUpdate = jasmine.createSpy('createOrUpdate').and.returnValue(of({ succeeded: false }));
    TestBed.configureTestingModule({
      imports: [ProjectExpenseManagementComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        MessageService,
        { provide: AuthService, useValue: { hasPermission: () => true, hasAnyPermission: () => true, permissions: signal([]) } },
        { provide: ExpenseApiService, useValue: { createOrUpdate, getByProjectStageId: () => of({}) } },
        { provide: LookupClient, useValue: { getAllLookups: () => of({}) } },
        { provide: CurrencyClient, useValue: { getAll: () => of({}) } },
        { provide: AttachmentService, useValue: { getAttachments: () => of([]) } },
        { provide: MaterialCatalogService, useValue: { getPage: () => of({}), getCached: () => null } },
      ],
    }).overrideComponent(ProjectExpenseManagementComponent, { remove: { providers: [LookupClient] } });
    fixture = TestBed.createComponent(ProjectExpenseManagementComponent);
    page = fixture.componentInstance;
    page.openNewForm();
    fixture.detectChanges();
  });

  it('requires both cheque inputs and serializes the number and calendar date', () => {
    selectStatus(ExpenseStatus.PaidByCheck);
    expect(chequeInput('number')?.required).toBeTrue();
    expect(chequeInput('date')?.required).toBeTrue();

    page.handleSave();
    expect(createOrUpdate).not.toHaveBeenCalled();

    const numberInput = chequeInput('number')!;
    numberInput.value = '  00123  ';
    numberInput.dispatchEvent(new Event('input'));
    page.handleSave();
    expect(createOrUpdate).not.toHaveBeenCalled();

    fixture.debugElement.query(By.css('p-datepicker[inputId="expense-cheque-date"]'))
      .triggerEventHandler('ngModelChange', new Date(2026, 10, 28));
    page.handleSave();
    expect(savedPayload()).toEqual(jasmine.objectContaining({
      status: 'paidByCheck', chequeNumber: '00123', chequeDate: '2026-11-28',
    }));
  });

  it('hides and omits cheque details for both Open and Paid', () => {
    expect(page.formStatus()).toBe(ExpenseStatus.Open);
    expect(chequeInput('number')).toBeNull();
    expect(chequeInput('date')).toBeNull();
    selectStatus(ExpenseStatus.PaidByCheck);
    page.formChequeNumber.set('00123');
    page.formChequeDate.set(new Date(2026, 10, 28));

    for (const status of [ExpenseStatus.Open, ExpenseStatus.Paid]) {
      selectStatus(status);
      expect(chequeInput('number')).toBeNull();
      expect(chequeInput('date')).toBeNull();
      page.handleSave();
      const payload = savedPayload();
      expect(payload['status']).toBe(status);
      expect(payload['chequeNumber']).toBeUndefined();
      expect(payload['chequeDate']).toBeUndefined();
    }
  });

  it('populates the saved cheque details when editing', async () => {
    page.openEditForm(GetExpenseDto.fromJS({
      id: 42, status: 'paidByCheck', chequeNumber: '00123', chequeDate: '2026-11-28',
    }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(chequeInput('number')?.value).toBe('00123');
    expect(chequeInput('date')?.value).toBe('2026-11-28');
    page.handleSave();
    expect(savedPayload()).toEqual(jasmine.objectContaining({
      id: 42, status: 'paidByCheck', chequeNumber: '00123', chequeDate: '2026-11-28',
    }));
  });
});
