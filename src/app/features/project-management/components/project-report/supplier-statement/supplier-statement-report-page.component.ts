import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { map, throwError } from 'rxjs';

import { GetExpensesReportQuery, ReportClient } from '../../../../../../nswag/api-client';
import { SupplierService } from '../../../../supplier/services/supplier.service';
import { ProjectStageReportPageComponent, RenderProjectStageReport } from '../stage-report-page/project-stage-report-page.component';
import { ReportDirectorySelectComponent } from '../stage-report-page/report-directory-select.component';
import { loadReportOptions, reportDirectoryOption, ReportOption } from '../stage-report-page/report-options';
import { buildSupplierStatementReportHtml } from './supplier-statement-report.builder';

@Component({
  selector: 'app-supplier-statement-report-page',
  imports: [ProjectStageReportPageComponent, ReportDirectorySelectComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './supplier-statement-report-page.component.html',
})
export class SupplierStatementReportPageComponent {
  private readonly supplierService = inject(SupplierService);
  private readonly reportClient = inject(ReportClient);

  protected readonly selectedSupplier = signal<ReportOption | null>(null);
  protected readonly loadSuppliers = () => loadReportOptions(
    (page, size) => this.supplierService.getAllSuppliers(page, size),
    supplier => supplier.isDeleted ? null : reportDirectoryOption(supplier.id, supplier.name),
  );

  protected readonly renderReport: RenderProjectStageReport = ({ projectId, projectStageIds, language }, translations) => {
    const supplier = this.selectedSupplier();
    if (!supplier) return throwError(() => new Error('Select a supplier before generating the statement'));

    const query = new GetExpensesReportQuery({ projectId, projectStageIds, supplierId: supplier.value });
    return this.reportClient.getSupplierStatement(query).pipe(
      map(response => {
        if (response.succeeded === false || !response.data?.project) {
          throw new Error('Supplier statement request failed');
        }
        return buildSupplierStatementReportHtml(response.data, supplier, language, translations);
      }),
    );
  };
}
