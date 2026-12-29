import { HttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ExpensesReportDtoResponse, MainContractorReportDtoResponse, ProjectMainContractorClient, ReportClient } from '../../../../../../nswag/api-client';
import { ConstructorService } from '../../../../constructor/services/constructor.service';
import { SupplierService } from '../../../../supplier/services/supplier.service';
import { ProjectApiService } from '../../../services/project-api.service';
import { MainContractorsReportPageComponent } from '../main-contractors/main-contractors-report-page.component';
import { SupplierStatementReportPageComponent } from '../supplier-statement/supplier-statement-report-page.component';

describe('Project stage report directory filters', () => {
  const project = { id: 5, title: 'Project', projectStages: [{ id: 36, mileStone: { name: 'Stage' } }] };
  const mainContractor = { id: 12, name: 'Contractor' };
  const otherContractor = { id: 13, name: 'Not on this stage' };
  let contracts: jasmine.SpyObj<ProjectMainContractorClient>;
  const supplier = { id: 21, name: 'Supplier' };
  const page = <T>(entry: T) => of({ succeeded: true, data: { data: [entry], totalPages: 1 } });
  let reportClient: jasmine.SpyObj<ReportClient>;

  beforeEach(() => {
    reportClient = jasmine.createSpyObj<ReportClient>('ReportClient', ['getMainContractorReport', 'getSupplierStatement']);
    TestBed.configureTestingModule({
      imports: [MainContractorsReportPageComponent, SupplierStatementReportPageComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        { provide: HttpClient, useValue: { get: () => of({}) } },
        { provide: ProjectApiService, useValue: {
          getAllProjects: () => page(project),
          getProjectById: () => of({ succeeded: true, data: project }),
        } },
        { provide: ConstructorService, useValue: { getAllConstructors: () => of({ succeeded: true, data: { data: [mainContractor, otherContractor], totalPages: 1 } }) } },
        { provide: SupplierService, useValue: { getAllSuppliers: () => page(supplier) } },
        { provide: ReportClient, useValue: reportClient },
      ],
    });
    contracts = jasmine.createSpyObj<ProjectMainContractorClient>('ProjectMainContractorClient', ['getByStageId']);
    contracts.getByStageId.and.returnValue(page({ constructorId: 12 }) as unknown as ReturnType<ProjectMainContractorClient['getByStageId']>);
    TestBed.overrideComponent(MainContractorsReportPageComponent, { set: { providers: [{ provide: ProjectMainContractorClient, useValue: contracts }] } });
  });

  function selectProjectAndStage(fixture: ComponentFixture<unknown>): void {
    fixture.detectChanges();
    fixture.debugElement.query(By.css('p-select')).triggerEventHandler('ngModelChange', project.id);
    fixture.detectChanges();
    fixture.debugElement.query(By.css('p-multiselect')).triggerEventHandler('ngModelChange', [36]);
    fixture.detectChanges();
  }

  function selectParty(fixture: ComponentFixture<unknown>, inputId: string, id: number): void {
    const directory = fixture.debugElement.query(By.css('app-report-directory-select p-select'));
    expect(directory.nativeElement.querySelector(`#${inputId}[role="combobox"]`)).not.toBeNull();
    directory.triggerEventHandler('ngModelChange', id);
    fixture.detectChanges();
  }

  function previewButton(fixture: ComponentFixture<unknown>): HTMLButtonElement {
    return fixture.nativeElement.querySelector('.report-actions button');
  }

  it('shows the contractor selector and sends its ID with the selected stage', () => {
    const fixture = TestBed.createComponent(MainContractorsReportPageComponent);
    reportClient.getMainContractorReport.and.returnValue(of(MainContractorReportDtoResponse.fromJS({ succeeded: true, data: { project } })));
    selectProjectAndStage(fixture);
    expect(previewButton(fixture).disabled).toBeTrue();
    selectParty(fixture, 'main-contractors-report-contractor', mainContractor.id);
    expect(previewButton(fixture).disabled).toBeFalse();
    previewButton(fixture).click();
    expect(reportClient.getMainContractorReport.calls.mostRecent()?.args[0]?.toJSON()).toEqual({
      projectId: 5,
      projectStageIds: [36],
      constructorId: 12,
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('iframe.report-preview')?.srcdoc).toContain('assets/styles/report-document.css');
  });

  it('lists only the contractors with a contract on the picked stages', () => {
    const fixture = TestBed.createComponent(MainContractorsReportPageComponent);
    const options = () => fixture.debugElement.query(By.css('app-report-directory-select p-select')).componentInstance.options()
      .map((option: { value: number }) => option.value);
    fixture.detectChanges();
    expect(options()).toEqual([]);
    expect(contracts.getByStageId).not.toHaveBeenCalled();
    selectProjectAndStage(fixture);
    expect(contracts.getByStageId.calls.mostRecent().args[0]).toBe(36);
    expect(options()).toEqual([12]);
    selectParty(fixture, 'main-contractors-report-contractor', 12);
    fixture.debugElement.query(By.css('p-multiselect')).triggerEventHandler('ngModelChange', []);
    fixture.detectChanges();
    expect(options()).toEqual([]);
    expect(previewButton(fixture).disabled).toBeTrue();
  });

  it('shows the supplier selector and sends its ID with the selected stage', () => {
    const fixture = TestBed.createComponent(SupplierStatementReportPageComponent);
    const statement = ExpensesReportDtoResponse.fromJS({
      succeeded: true,
      data: {
        project,
        stages: [
          { id: 36, milestoneName: 'Structure', expenses: [{
            supplierId: 21, expenseDate: '2026-05-22T09:00:00Z', expenseNo: 'EXP-1', totalAmount: 1200.5,
            notes: 'Site materials', status: 'paidByCheck', checkNumber: 'CHK-20', checkDate: '2026-05-23T09:00:00Z', paid: true,
          }] },
        ],
      },
    });
    reportClient.getSupplierStatement.and.returnValue(of(statement));
    selectProjectAndStage(fixture);
    expect(previewButton(fixture).disabled).toBeTrue();
    selectParty(fixture, 'supplier-statement-supplier', supplier.id);
    expect(previewButton(fixture).disabled).toBeFalse();
    previewButton(fixture).click();
    expect(reportClient.getSupplierStatement.calls.mostRecent()?.args[0]?.toJSON()).toEqual({
      projectId: 5,
      projectStageIds: [36],
      supplierId: 21,
    });
    fixture.detectChanges();
    const html: string = fixture.nativeElement.querySelector('iframe.report-preview').srcdoc;
    const document = new DOMParser().parseFromString(html, 'text/html');
    const columns = [...document.querySelectorAll('.report-stage thead th')].map(cell => cell.textContent);

    expect(html).toContain('assets/styles/report-document.css');
    expect(document.querySelector('.report-overview .report-facts')?.textContent).toContain('Supplier');
    expect(columns).toEqual([
      'projectTabs.expenses.columns.date', 'projectTabs.expenses.columns.expenseNo', 'projectTabs.expenses.list.totalAmount',
      'projectTabs.expenses.columns.notes', 'common.status', 'dialogs.contractorPayment.chequeNo',
      'supplierStatementReport.chequeDate', 'projectTabs.expenses.columns.paid',
    ]);
    expect(document.querySelector('.report-stage tbody')?.textContent).toContain('EXP-1');
    expect(document.querySelector('.report-stage tbody')?.textContent).toContain('CHK-20');
    expect(document.querySelector('.report-footer')?.textContent).toContain('1,200.500');
  });
});
