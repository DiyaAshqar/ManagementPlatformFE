import { HttpClient } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';
import { finalize, Observable, Subscription, switchMap } from 'rxjs';

import { ProjectStageDto } from '../../../../../../nswag/api-client';
import { PrintService } from '../../../../../shared/services/print.service';
import { ProjectApiService } from '../../../services/project-api.service';
import { ProjectReportLanguage } from '../models/project-report.model';
import { projectStageLabel } from '../utilities/project-stage-report-document.util';
import { loadReportOptions, ReportOption } from './report-options';

export interface ProjectStageReportSelection {
  projectId: number;
  projectStageIds: number[];
  language: ProjectReportLanguage;
}

export type RenderProjectStageReport = (
  selection: ProjectStageReportSelection,
  translations: Record<string, unknown>,
) => Observable<string>;

@Component({
  selector: 'app-project-stage-report-page',
  imports: [FormsModule, TranslatePipe, ButtonModule, CardModule, MultiSelectModule, SelectModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './project-stage-report-page.component.html',
})
export class ProjectStageReportPageComponent {
  private readonly http = inject(HttpClient);
  private readonly projectApi = inject(ProjectApiService);
  private readonly printService = inject(PrintService);
  private readonly translate = inject(TranslateService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  readonly titleKey = input.required<string>();
  readonly descriptionKey = input.required<string>();
  readonly emptyPreviewKey = input('projectReport.stageReport.emptyPreview');
  readonly additionalFilterValid = input(true);
  readonly renderReport = input.required<RenderProjectStageReport>();
  /** The picked stages, so an extra filter can follow them. */
  readonly stagesChange = output<number[]>();

  protected readonly languageOptions = [
    { label: 'العربية', value: 'ar' },
    { label: 'English', value: 'en' },
  ];
  protected selectedProjectId: number | null = null;
  protected selectedStageIds: number[] = [];
  protected selectedLanguage: ProjectReportLanguage = 'ar';

  protected readonly projectOptions = signal<ReportOption[]>([]);
  protected readonly stageOptions = signal<ReportOption[]>([]);
  protected readonly loadingProjects = signal(false);
  protected readonly loadingStages = signal(false);
  protected readonly loadingReport = signal(false);
  protected readonly projectsError = signal(false);
  protected readonly stagesError = signal(false);
  protected readonly reportError = signal(false);

  private readonly reportHtml = signal('');
  protected readonly previewHtml = computed(() => {
    const html = this.reportHtml();
    return html ? this.sanitizer.bypassSecurityTrustHtml(html) : null;
  });
  private stagesRequest?: Subscription;
  private reportRequest?: Subscription;

  constructor() {
    this.loadProjects();
  }

  protected loadProjects(): void {
    this.loadingProjects.set(true);
    this.projectsError.set(false);
    loadReportOptions((page, size) => this.projectApi.getAllProjects(page, size), project => project.id == null ? null : {
      value: project.id,
      label: project.title || project.projectNumber || `#${project.id}`,
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingProjects.set(false)),
    ).subscribe({
      next: projects => this.projectOptions.set(projects),
      error: () => this.projectsError.set(true),
    });
  }

  protected changeProject(projectId: number | null): void {
    this.stagesRequest?.unsubscribe();
    this.selectedProjectId = projectId;
    this.selectedStageIds = [];
    this.stagesChange.emit([]);
    this.stageOptions.set([]);
    this.stagesError.set(false);
    this.clearReport();
    if (projectId == null) return;

    this.loadingStages.set(true);
    this.stagesRequest = this.projectApi.getProjectById(projectId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingStages.set(false)),
    ).subscribe({
      next: response => {
        if (response.succeeded === false || !response.data) {
          this.stagesError.set(true);
          return;
        }
        this.stageOptions.set((response.data.projectStages ?? []).flatMap(stage => this.stageOption(stage)));
      },
      error: () => this.stagesError.set(true),
    });
  }

  protected changeStages(stageIds: number[] | null): void {
    this.selectedStageIds = stageIds ?? [];
    this.stagesChange.emit(this.selectedStageIds);
    this.clearReport();
  }

  protected changeLanguage(language: ProjectReportLanguage): void {
    this.selectedLanguage = language;
    this.clearReport();
  }

  protected loadReport(): void {
    const projectId = this.selectedProjectId;
    const projectStageIds = [...this.selectedStageIds];
    if (projectId == null || !projectStageIds.length || !this.additionalFilterValid() || this.loadingReport()) return;

    this.clearReport();
    this.loadingReport.set(true);
    const language = this.selectedLanguage;
    this.reportRequest = this.http.get<Record<string, unknown>>(`assets/i18n/${language}.json`).pipe(
      switchMap(translations => this.renderReport()({ projectId, projectStageIds, language }, translations)),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loadingReport.set(false)),
    ).subscribe({
      next: html => this.reportHtml.set(html),
      error: () => this.reportError.set(true),
    });
  }

  protected print(): void {
    const html = this.reportHtml();
    if (html) this.printService.openAndPrint(html);
  }

  clearReport(): void {
    this.reportRequest?.unsubscribe();
    this.reportHtml.set('');
    this.reportError.set(false);
  }

  private stageOption(stage: ProjectStageDto): ReportOption[] {
    if (stage.id == null) return [];
    return [{
      value: stage.id,
      label: projectStageLabel(stage.mileStone?.name, stage.stageType, stage.id, key => this.translate.instant(key)),
    }];
  }
}
