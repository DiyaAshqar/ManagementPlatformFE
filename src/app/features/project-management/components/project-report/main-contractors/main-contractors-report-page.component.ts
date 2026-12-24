import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { map, throwError } from 'rxjs';

import { GetMainContractorReportQuery, ReportClient } from '../../../../../../nswag/api-client';
import { ConstructorService } from '../../../../constructor/services/constructor.service';
import { ProjectStageReportPageComponent, RenderProjectStageReport } from '../stage-report-page/project-stage-report-page.component';
import { ReportDirectorySelectComponent } from '../stage-report-page/report-directory-select.component';
import { loadReportOptions, reportDirectoryOption, ReportOption } from '../stage-report-page/report-options';
import { buildMainContractorsReportHtml } from './main-contractors-report.builder';

@Component({
  selector: 'app-main-contractors-report-page',
  imports: [ProjectStageReportPageComponent, ReportDirectorySelectComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-project-stage-report-page
      #reportPage
      titleKey="mainContractorReport.title"
      descriptionKey="mainContractorReport.description"
      emptyPreviewKey="mainContractorReport.emptyPreview"
      [additionalFilterValid]="selectedContractor() !== null"
      [renderReport]="renderReport">
      <app-report-directory-select
        report-filter
        selectId="main-contractors-report-contractor"
        labelKey="dialogs.contractor.contractor"
        placeholderKey="mainContractorReport.selectContractor"
        loadErrorKey="mainContractorReport.contractorsError"
        emptyKey="mainContractorReport.noContractors"
        [loadOptions]="loadContractors"
        (selectionChange)="selectedContractor.set($event); reportPage.clearReport()">
      </app-report-directory-select>
    </app-project-stage-report-page>
  `,
})
export class MainContractorsReportPageComponent {
  private readonly constructorService = inject(ConstructorService);
  private readonly reportClient = inject(ReportClient);

  protected readonly selectedContractor = signal<ReportOption | null>(null);
  protected readonly loadContractors = () => loadReportOptions(
    (page, size) => this.constructorService.getAllConstructors(page, size),
    contractor => reportDirectoryOption(contractor.id, contractor.name),
  );

  protected readonly renderReport: RenderProjectStageReport = ({ projectId, projectStageIds, language }, translations) => {
    const contractor = this.selectedContractor();
    if (!contractor) return throwError(() => new Error('Select a contractor before generating the report'));

    const query = new GetMainContractorReportQuery({ projectId, projectStageIds, constructorId: contractor.value });
    return this.reportClient.getMainContractorReport(query).pipe(
      map(response => {
        if (response.succeeded === false || !response.data?.project) {
          throw new Error('Main contractors report request failed');
        }
        return buildMainContractorsReportHtml(response.data, contractor, language, translations);
      }),
    );
  };
}
