import { HttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { By } from '@angular/platform-browser';
import { TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ExpensesReportDtoResponse, MainContractorReportDtoResponse, ReportClient } from '../../../../../../nswag/api-client';
import { ConstructorService } from '../../../../constructor/services/constructor.service';
import { SupplierService } from '../../../../supplier/services/supplier.service';
import { ProjectApiService } from '../../../services/project-api.service';
import { MainContractorsReportPageComponent } from '../main-contractors/main-contractors-report-page.component';
import { SupplierStatementReportPageComponent } from '../supplier-statement/supplier-statement-report-page.component';

describe('Project stage report directory filters', () => {
  const project = { id: 5, title: 'Project', projectStages: [{ id: 36, mileStone: { name: 'Stage' } }] };
  const mainContractor = { id: 12, name: 'Contractor' };
  const supplier = { id: 21, name: 'Supplier' };
  const page = <T>(entry: T) => of({ succeeded: true, data: { data: [entry], totalPages: 1 } });
  let reportClient: jasmine.SpyObj<ReportClient>;

  beforeEach(() => {
    reportClient = jasmine.createSpyObj<ReportClient>('ReportClient', ['getMainContractorReport', 'getSupplierStatement']);
    TestBed.configureTestingModule({
      imports: [MainContractorsReportPageComponent, SupplierStatementReportPageComponent, TranslateModule.forRoot()],
      providers: [
        provideNoopAnimations(),
        { provide: HttpClient, useValue: { get: () => of({}) } },
        { provide: ProjectApiService, useValue: {
          getAllProjects: () => page(project),
          getProjectById: () => of({ succeeded: true, data: project }),
        } },
        { provide: ConstructorService, useValue: { getAllConstructors: () => page(mainContractor) } },
        { provide: SupplierService, useValue: { getAllSuppliers: () => page(supplier) } },
        { provide: ReportClient, useValue: reportClient },
      ],
    });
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
    expect(fixture.nativeElement.querySelector('iframe.report-preview')).not.toBeNull();
  });

  it('shows the supplier selector and sends its ID with the selected stage', () => {
    const fixture = TestBed.createComponent(SupplierStatementReportPageComponent);
    reportClient.getSupplierStatement.and.returnValue(of(ExpensesReportDtoResponse.fromJS({ succeeded: true, data: { project } })));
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
    expect(fixture.nativeElement.querySelector('iframe.report-preview')).not.toBeNull();
  });
});
