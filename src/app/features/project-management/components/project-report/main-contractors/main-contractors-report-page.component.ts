import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { catchError, forkJoin, map, Observable, of, shareReplay, throwError } from 'rxjs';

import { GetMainContractorReportQuery, ProjectMainContractorClient, ReportClient } from '../../../../../../nswag/api-client';
import { ConstructorService } from '../../../../constructor/services/constructor.service';
import { ProjectStageReportPageComponent, RenderProjectStageReport } from '../stage-report-page/project-stage-report-page.component';
import { ReportDirectorySelectComponent } from '../stage-report-page/report-directory-select.component';
import { loadReportOptions, reportDirectoryOption, ReportOption } from '../stage-report-page/report-options';
import { buildMainContractorsReportHtml } from './main-contractors-report.builder';

@Component({
  selector: 'app-main-contractors-report-page',
  imports: [ProjectStageReportPageComponent, ReportDirectorySelectComponent],
  providers: [ProjectMainContractorClient],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <app-project-stage-report-page
      #reportPage
      titleKey="mainContractorReport.title"
      descriptionKey="mainContractorReport.description"
      emptyPreviewKey="mainContractorReport.emptyPreview"
      [additionalFilterValid]="selectedContractor() !== null"
      [renderReport]="renderReport"
      (stagesChange)="stageIds.set($event)">
      <app-report-directory-select
        report-filter
        selectId="main-contractors-report-contractor"
        labelKey="dialogs.contractor.contractor"
        placeholderKey="mainContractorReport.selectContractor"
        loadErrorKey="mainContractorReport.contractorsError"
        [emptyKey]="stageIds().length ? 'mainContractorReport.noStageContractors' : 'mainContractorReport.pickStages'"
        [loadOptions]="loadContractors()"
        (selectionChange)="selectedContractor.set($event); reportPage.clearReport()">
      </app-report-directory-select>
    </app-project-stage-report-page>
  `,
})
export class MainContractorsReportPageComponent {
  private readonly constructorService = inject(ConstructorService);
  private readonly reportClient = inject(ReportClient);
  private readonly contractClient = inject(ProjectMainContractorClient);

  protected readonly selectedContractor = signal<ReportOption | null>(null);
  protected readonly stageIds = signal<number[]>([]);
  private directory?: Observable<ReportOption[]>;

  /** Only the contractors with a contract on a picked stage. */
  protected readonly loadContractors = computed(() => {
    const stageIds = this.stageIds();
    return () => stageIds.length
      ? forkJoin([this.contractorNames(), forkJoin(stageIds.map(id => this.contractorsOf(id)))]).pipe(
        map(([names, stages]) => {
          const ids = new Set(stages.flat().map(option => option.value));
          return names.filter(option => ids.has(option.value));
        }),
      )
      : of<ReportOption[]>([]);
  });

  /** The contracts carry only the contractor's id. The names are read once; a failed read is tried again. */
  private contractorNames(): Observable<ReportOption[]> {
    return this.directory ??= loadReportOptions(
      (page, size) => this.constructorService.getAllConstructors(page, size),
      contractor => reportDirectoryOption(contractor.id, contractor.name),
    ).pipe(
      catchError((error: unknown) => {
        this.directory = undefined;
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
  }

  private contractorsOf(stageId: number): Observable<ReportOption[]> {
    return loadReportOptions(
      (page, size) => this.contractClient.getByStageId(stageId, false, false, page, size, undefined),
      contract => reportDirectoryOption(contract.constructorId, undefined),
    );
  }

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
