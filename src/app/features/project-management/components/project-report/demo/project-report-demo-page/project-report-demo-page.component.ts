import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { catchError, map, of, switchMap } from 'rxjs';

import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { CheckboxModule } from 'primeng/checkbox';
import { MultiSelectModule } from 'primeng/multiselect';
import { SelectModule } from 'primeng/select';

import { AgreementDetailsDto, GetProjectStagesSummaryQuery, ProjectClient, ProjectStagesSummaryDto, ProjectStageDetailsDto, ProjectStageDto, ReportClient } from '../../../../../../../nswag/api-client';
import { HasPermissionDirective } from '../../../../../../core/auth/directives/has-permission.directive';
import { AppNumberPipe, formatAppNumber } from '../../../../../../shared/pipes/app-number.pipe';
import { Permissions } from '../../../../../../core/auth/models/auth.models';
import { AuthService } from '../../../../../../core/auth/services/auth.service';
import { LanguageService } from '../../../../../../core/services/language.service';
import { buildReportDocument, buildReportTitle, escapeHtml } from '../../../../../../shared/utils/report-document.util';
import { PrintService } from '../../../../../../shared/services/print.service';
import { buildProjectReportHtml, Translate } from '../../builders/project-report.builder';
import {
  ProjectReportConfig,
  ProjectReportLanguage,
  ProjectReportSectionKey,
  ProjectReportSnapshot,
  ProjectReportType,
  PROJECT_REPORT_SECTION_KEYS,
} from '../../models/project-report.model';
import { formatReportDate } from '../../utilities/project-report-calculations.util';
import { resolveReportSections } from '../../utilities/project-report-sections.util';
import { resolveTranslationKey } from '../../utilities/project-report-translate.util';
import { buildStageDataTablesHtml, EngineeringFeesSection, StageDataTableKey, STAGE_DATA_TABLE_OPTIONS } from '../project-report-demo-stage-tables';

interface Option<V> {
  label: string;
  value: V;
}

type DataTypeCardKey = StageDataTableKey | 'photos';

interface DataTypeCard {
  key: DataTypeCardKey;
  badge: string;
  color: string;
  icon: string;
}

interface MilestoneSummary {
  id: number;
  name: string;
  boq: number;
  mc: number;
  purchaseOrders: number;
  variationOrders: number;
  surveyingVisits: number;
  savings: number;
  expenses: number;
  budget: number;
  actual: number;
  total: number;
  budgetPercentage: number | null;
}
const PHOTOS_CARD: DataTypeCard = {
  key: 'photos', badge: 'IMG', color: 'var(--report-category-photo)', icon: 'pi-images',
};

const LANGUAGE_KEYS: Record<ProjectReportLanguage, string> = {
  en: 'projectDetail.printDialog.languageEnglish',
  ar: 'projectDetail.printDialog.languageArabic',
};

@Component({
  selector: 'app-project-report-demo-page',
  standalone: true,
  imports: [FormsModule, ButtonModule, CardModule, SelectModule, CheckboxModule, MultiSelectModule, HasPermissionDirective, AppNumberPipe, TranslatePipe],
  templateUrl: './project-report-demo-page.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './project-report-demo-page.component.scss',
})
export class ProjectReportDemoPageComponent {
  private readonly http = inject(HttpClient);
  private readonly projectClient = inject(ProjectClient);
  private readonly reportClient = inject(ReportClient);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly printService = inject(PrintService);
  private readonly authService = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly reportLanguageOverride = signal<ProjectReportLanguage | null>(null);
  readonly isRTL = this.language.isRTL;
  readonly selectedLanguage = computed(() => this.reportLanguageOverride() ?? (this.language.currentLanguage() === 'ar' ? 'ar' : 'en'));
  private readonly documentTranslations = toSignal(toObservable(this.selectedLanguage).pipe(
    switchMap(language => this.http.get<Record<string, unknown>>(`/assets/i18n/${language}.json`).pipe(
      map(translations => ({ language, translations })),
      catchError(() => of({ language, translations: null })),
    )),
  ));
  readonly documentTranslationReady = computed(() => this.documentTranslations()?.language === this.selectedLanguage() && !!this.documentTranslations()?.translations);
  readonly documentTranslationFailed = computed(() => this.documentTranslations()?.language === this.selectedLanguage() && this.documentTranslations()?.translations === null);
  readonly Permissions = Permissions;

  get canViewFinanceDetails(): boolean {
    return this.authService.hasPermission(Permissions.ProjectReport.ViewFinanceDetails);
  }

  readonly languageOptions = toSignal(this.translate.stream(Object.values(LANGUAGE_KEYS)).pipe(
    map(labels => (['en', 'ar'] as const).map(value => ({ label: labels[LANGUAGE_KEYS[value]], value }))),
  ), { initialValue: [] });
  readonly dataTypeCards: DataTypeCard[] = [...STAGE_DATA_TABLE_OPTIONS, PHOTOS_CARD];
  enabledStageTables = new Set<StageDataTableKey>(STAGE_DATA_TABLE_OPTIONS.map((option) => option.key));

  projectOptions: Option<number>[] = [];
  stageOptions: Option<number>[] = [];
  selectedProjectId: number | null = null;
  selectedStageIds: number[] = [];
  viewMode: 'detailed' | 'summary' = 'detailed';
  selectedType: ProjectReportType = 'full';
  asOfDate = new Date();
  includeCompanyHeader = true;
  includeFinancial = true;
  includeDocuments = true;
  includePhotos = true;
  includeSignatures = true;
  includePercentageFees = true;
  hideOverview = false;
  confidential = false;
  customSections: ProjectReportSectionKey[] = [...PROJECT_REPORT_SECTION_KEYS];

  readonly isRendering = signal(false);
  readonly isLoadingProjects = signal(false);
  readonly isLoadingStages = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly previewHtml = signal<SafeHtml | null>(null);
  private details: AgreementDetailsDto | null = null;
  private stage: ProjectStageDetailsDto | null = null;
  private stagesSummary: ProjectStagesSummaryDto[] = [];
  private summaryOwnerPayments: number | null = null;
  private lastGeneratedHtml = '';
  private stageLoadVersion = 0;
  private reportLoadVersion = 0;

  constructor() {
    effect(() => {
      this.selectedLanguage();
      this.documentTranslations();
      untracked(() => this.refresh());
    });
    this.loadProjects();
  }

  changeReportLanguage(language: ProjectReportLanguage): void {
    this.reportLanguageOverride.set(language);
  }

  get hasSelectedMilestones(): boolean {
    return this.selectedStageIds.length > 0;
  }

  get milestoneSummaries(): MilestoneSummary[] {
    if (!this.stagesSummary.length && this.stage) {
      return [this.summarizeStage(this.stage)];
    }
    return this.stagesSummary.map((item) => this.fromStagesSummary(item));
  }

  private summarizeStage(stage: ProjectStageDetailsDto): MilestoneSummary {
    const sum = (values: (number | undefined)[]) => values.reduce<number>((total, value) => total + (value ?? 0), 0);
    const budget = sum((stage.boqs ?? []).map((item) => item.subTotal));
    const actual = sum((stage.expenses ?? []).map((item) => item.totalAmount));
    return this.fromStagesSummary(new ProjectStagesSummaryDto({
      id: stage.id, milestone: stage.milestone,
      boqsTotal: budget, expensesTotal: actual,
      // Paid amounts, as in the backend summary, the SUM block and the payment claim.
      mCsTotal: sum((stage.mainContractors ?? []).map((item) => item.totalPayments)),
      pOsTotal: sum((stage.purchaseOrders ?? []).map((item) => item.subTotal)),
      vOsTotal: sum((stage.variationOrders ?? []).map((item) => item.subTotal)),
      sVsTotal: sum((stage.surveyingVisits ?? []).map((item) => item.subTotal)),
      taskSavingsTotal: sum((stage.savingItemTasks ?? []).flatMap((item) => (item.subTasks ?? []).map((subtask) => subtask.cost))),
      budgetPercentage: this.ratio(actual, budget) ?? undefined,
    }));
  }

  get grandTotal(): MilestoneSummary | null {
    const summaries = this.milestoneSummaries;
    if (!summaries.length) return null;
    const sum = (key: keyof Omit<MilestoneSummary, 'id' | 'name'>) => summaries.reduce((total, item) => total + (item[key] as number), 0);
    const budget = sum('budget');
    const actual = sum('actual');
    return { id: 0, name: '', boq: sum('boq'), mc: sum('mc'), purchaseOrders: sum('purchaseOrders'), variationOrders: sum('variationOrders'), surveyingVisits: sum('surveyingVisits'), savings: sum('savings'), expenses: sum('expenses'), budget, actual, total: sum('total'), budgetPercentage: this.ratio(actual, budget) };
  }

  /** Brief project header shown above the summary (screen + print). */
  get projectInfo(): { labelKey: string; value: string }[] {
    return this.projectInfoFor(this.isRTL() ? 'ar' : 'en');
  }

  private projectInfoFor(language: ProjectReportLanguage): { labelKey: string; value: string }[] {
    const data = this.details;
    if (!data) return [];
    const date = (value?: Date) => value ? formatReportDate(value, language) : '—';
    const ownerPayments = this.summaryOwnerPayments ?? data.project?.totalOfOwnerPayments ?? 0;
    const info = [
      { labelKey: 'projectReport.agreement.projectName', value: data.project?.title ?? data.projectName ?? '—' },
      { labelKey: 'projectReport.cover.projectNumber', value: data.project?.projectNumber ?? data.projectNumber ?? '—' },
      { labelKey: 'projectReport.cover.client', value: data.client?.contactPerson ?? '—' },
      { labelKey: 'projectReport.summary.startDate', value: date(data.project?.startDate ?? data.estimatedStartDate) },
      { labelKey: 'projectReport.summary.endDate', value: date(data.project?.endDate ?? data.estimatedEndDate) },
    ];
    if (this.isCardSelected('ownerPayment')) {
      info.push({ labelKey: 'projectReport.page.cards.ownerPayment.title', value: formatAppNumber(ownerPayments) ?? '0' });
    }
    return info;
  }

  get percentageFees(): number | null {
    return this.details?.agreementPayment?.monthlyPayment?.percentageFees ?? null;
  }

  /** Engineering office fees = percentageFees% × grand total. */
  get engineeringFees(): number | null {
    if (!this.includePercentageFees || !this.canViewFinanceDetails) return null;
    const total = this.grandTotal;
    const pct = this.percentageFees;
    return total && pct !== null ? (total.total * pct) / 100 : null;
  }

  /** Fees for the detailed report's single stage, on the same base as SUM and the summary. A rate of 0 means the agreement is not percentage based. */
  private get stageEngineeringFees(): EngineeringFeesSection | null {
    const rate = this.percentageFees;
    if (!this.stage || !rate || !this.includePercentageFees || !this.canViewFinanceDetails) return null;
    const base = this.summarizeStage(this.stage).total;
    return { rate, base, amount: (base * rate) / 100 };
  }

  ratio(actual: number, budget: number): number | null {
    return budget > 0 ? (actual / budget) * 100 : null;
  }

  isCardSelected(key: DataTypeCardKey): boolean {
    return key === 'photos' ? this.includePhotos : this.enabledStageTables.has(key);
  }

  /** The ratio compares expenses with the BOQ, so it would reveal either one when hidden. */
  get showBudgetRatio(): boolean {
    return this.isCardSelected('boq') && this.isCardSelected('exp');
  }

  toggleCard(key: DataTypeCardKey): void {
    if (key === 'photos') {
      this.includePhotos = !this.includePhotos;
    } else if (this.enabledStageTables.has(key)) {
      this.enabledStageTables.delete(key);
    } else {
      this.enabledStageTables.add(key);
    }
    this.refresh();
  }

  refresh(): void {
    const translate = this.getDocumentTranslator();
    if (!translate || !this.details || !this.stage) {
      this.lastGeneratedHtml = '';
      this.previewHtml.set(null);
      return;
    }
    if (this.isRendering()) return;

    const config: ProjectReportConfig = {
      type: this.selectedType, asOfDate: this.asOfDate, language: this.selectedLanguage(),
      includeCompanyHeader: this.includeCompanyHeader, includeFinancial: this.includeFinancial,
      includeDocuments: this.includeDocuments, includePhotos: this.includePhotos,
      includeSignatures: this.includeSignatures, includePercentageFees: this.includePercentageFees && this.canViewFinanceDetails,
      confidential: this.confidential, customSections: this.customSections, companyLogoDataUrl: undefined,
      hideOverview: this.hideOverview,
    };
    const sections = resolveReportSections(config);
    sections.delete('executiveSummary');
    if (!config.includeSignatures) sections.delete('signatures');

    const reportHtml = buildProjectReportHtml(this.buildSnapshot(translate), config, sections, translate);
    this.lastGeneratedHtml = this.injectStageDataTables(reportHtml, translate, config.language);
    this.previewHtml.set(this.sanitizer.bypassSecurityTrustHtml(this.lastGeneratedHtml));
  }

  private getDocumentTranslator(): Translate | null {
    const dictionary = this.documentTranslations();
    if (dictionary?.language !== this.selectedLanguage() || !dictionary.translations) return null;
    return (key, params) => resolveTranslationKey(dictionary.translations, key, params);
  }

  print(): void {
    if (this.documentTranslationReady() && this.lastGeneratedHtml) {
      this.printService.openAndPrint(this.lastGeneratedHtml);
    }
  }

  printSummary(): void {
    const translate = this.getDocumentTranslator();
    if (!translate) return;
    const summaries = this.milestoneSummaries;
    const total = this.grandTotal;
    if (!summaries.length || !total) return;

    const language = this.selectedLanguage();
    const escape = escapeHtml;
    const label = (key: string, params?: Record<string, unknown>) => escape(translate(key, params));
    const title = translate('projectReport.page.summaryTitle');
    const num = (value: number) => formatAppNumber(value) ?? '0';
    const pct = (value: number | null) => (value === null ? '—' : value.toFixed(2) + '%');
    const projectName = this.projectOptions.find((option) => option.value === this.selectedProjectId)?.label ?? '';
    const shown = (key: DataTypeCardKey) => this.isCardSelected(key);
    const allRows: [boolean, string, (item: MilestoneSummary) => string][] = [
      [shown('boq'), 'BOQ', (item) => num(item.boq)],
      [shown('pmc'), 'MC', (item) => num(item.mc)],
      [shown('po'), label('projectReport.page.cards.po.title'), (item) => num(item.purchaseOrders)],
      [shown('vo'), label('projectReport.page.cards.vo.title'), (item) => num(item.variationOrders)],
      [shown('sv'), label('projectReport.page.cards.sv.title'), (item) => num(item.surveyingVisits)],
      [shown('save'), label('projectReport.page.cards.save.title'), (item) => num(item.savings)],
      [shown('exp'), label('projectReport.page.cards.exp.title'), (item) => num(item.expenses)],
      [this.showBudgetRatio, label('projectReport.page.budgetStageRatio'), (item) => pct(item.budgetPercentage)],
    ];
    const rows = allRows.filter(([visible]) => visible);
    const allTotalRows: [boolean, string, string][] = [
      [shown('boq'), 'BOQ', num(total.boq)],
      [shown('pmc'), 'MC', num(total.mc)],
      [shown('vo'), label('projectReport.page.cards.vo.title'), num(total.variationOrders)],
      [shown('sv'), label('projectReport.page.cards.sv.title'), num(total.surveyingVisits)],
      [shown('exp'), label('projectReport.page.cards.exp.title'), num(total.expenses)],
      [this.showBudgetRatio, label('projectReport.page.budgetRatio'), pct(this.ratio(total.actual, total.budget))],
      [true, label('projectReport.page.grandTotal'), num(total.total)],
    ];
    const totalRows = allTotalRows
      .filter(([visible]) => visible)
      .map(([, heading, value]) => `<tr><th>${heading}</th><td>${value}</td></tr>`)
      .join('');
    // Same card layout as the on-screen summary view.
    const cards = summaries
      .map((item) => `<section class="report-summary-card"><h3>${escape(item.name)}</h3><dl>${rows
        .map(([, label, value]) => `<div><dt>${label}</dt><dd>${value(item)}</dd></div>`)
        .join('')}</dl><div class="card-total"><span>${label('common.total')}</span><strong>${num(item.total)}</strong></div></section>`)
      .join('');

    this.printService.openAndPrint(buildReportDocument({
      title,
      language,
      body: `
        <header class="report-overview">
          ${buildReportTitle(title, projectName)}
          <p>${formatReportDate(new Date(), language)}</p>
          <table class="facts-table cover-meta"><tbody>
            ${this.projectInfoFor(language).map(info => `<tr><th scope="row">${label(info.labelKey)}</th><td>${escape(info.value)}</td></tr>`).join('')}
          </tbody></table>
        </header>
        <div class="report-summary-grid">${cards}</div>
        <table class="report-summary-table">${totalRows}${!this.includePercentageFees || !this.canViewFinanceDetails || this.engineeringFees === null ? '' : `<tr><th>${label('projectReport.page.engineeringFees', { rate: this.percentageFees })}</th><td>${num(this.engineeringFees)}</td></tr><tr class="sum"><th>${label('projectReport.page.paymentClaimTotal')}</th><td>${num(total.total + this.engineeringFees)}</td></tr>`}</table>
      `,
    }));
  }

  onProjectChange(): void {
    const projectId = this.selectedProjectId;
    this.selectedStageIds = [];
    this.stageOptions = [];
    this.clearReport();
    if (!projectId) return;

    const requestVersion = ++this.stageLoadVersion;
    this.isLoadingStages.set(true);
    this.projectClient.getProjectById(projectId).subscribe({
      next: (response) => {
        if (requestVersion !== this.stageLoadVersion) return;
        this.stageOptions = (response.data?.projectStages ?? [])
          .filter((stage) => stage.id != null && stage.mileStone != null)
          .map((stage) => ({ label: this.getStageLabel(stage), value: stage.id! }));
        this.isLoadingStages.set(false);
        if (!this.stageOptions.length) this.loadError.set('projectReport.stageReport.noStages');
      },
      error: () => {
        if (requestVersion !== this.stageLoadVersion) return;
        this.isLoadingStages.set(false);
        this.loadError.set('projectReport.stageReport.stagesError');
      },
    });
  }

  onStageChange(): void {
    if (!this.selectedStageIds.length) {
      this.clearReport();
      return;
    }
    this.viewMode = this.selectedStageIds.length === 1 ? 'detailed' : 'summary';
  }

  // Stage data is fetched only on the "تحديث المعاينة" button, not on every stage pick.
  loadReport(): void {
    const projectId = this.selectedProjectId;
    const projectStageIds = [...this.selectedStageIds];
    if (!projectId || !projectStageIds.length || this.isRendering()) return;
    const requestVersion = ++this.reportLoadVersion;
    this.isRendering.set(true);
    const isSingleStage = projectStageIds.length === 1;
    const request = isSingleStage
      ? this.reportClient.getProjectStageDetails(projectId, projectStageIds[0])
      : this.reportClient.getProjectStagesSummary(new GetProjectStagesSummaryQuery({ projectId, projectStageIds }));
    request.subscribe({
      next: (response) => {
        if (requestVersion !== this.reportLoadVersion) return;
        if (!response.succeeded || !response.data?.project || (isSingleStage && !response.data.project.stage)) {
          this.loadError.set('projectReport.stageReport.noReportStages');
          this.isRendering.set(false);
          return;
        }
        this.stagesSummary = response.data.project.projectStagesSummary ?? [];
        this.summaryOwnerPayments = response.data.project.totalOfOwnerPayments ?? null;
        this.details = response.data;
        this.stage = isSingleStage ? response.data.project.stage! : null;
        this.lastGeneratedHtml = '';
        this.previewHtml.set(null);
        this.viewMode = isSingleStage ? 'detailed' : 'summary';
        this.loadError.set(null);
        this.isRendering.set(false);
        this.refresh();
      },
      error: () => {
        if (requestVersion !== this.reportLoadVersion) return;
        this.loadError.set('projectReport.stageReport.reportError');
        this.isRendering.set(false);
      },
    });
  }
  private loadProjects(): void {
    this.isLoadingProjects.set(true);
    this.projectClient.getAllProjects(1, 100, undefined, undefined, undefined, undefined, undefined, undefined).subscribe({
      next: (response) => {
        this.projectOptions = (response.data?.data ?? [])
          .filter((project) => project.id != null)
          .map((project) => ({ label: project.title || project.projectNumber || `#${project.id}`, value: project.id! }));
        this.isLoadingProjects.set(false);
        if (!this.projectOptions.length) this.loadError.set('projectReport.stageReport.noProjects');
      },
      error: () => {
        this.isLoadingProjects.set(false);
        this.loadError.set('projectReport.stageReport.projectsError');
      },
    });
  }

  private clearReport(): void {
    this.reportLoadVersion++;
    this.details = null;
    this.stage = null;
    this.stagesSummary = [];
    this.summaryOwnerPayments = null;
    this.lastGeneratedHtml = '';
    this.previewHtml.set(null);
    this.loadError.set(null);
  }

  private getStageLabel(stage: ProjectStageDto): string {
    return stage.mileStone?.name || `#${stage.id}`;
  }

  private fromStagesSummary(item: ProjectStagesSummaryDto): MilestoneSummary {
    const boq = item.boqsTotal ?? 0;
    const expenses = item.expensesTotal ?? 0;
    const mc = item.mCsTotal ?? 0;
    const variationOrders = item.vOsTotal ?? 0;
    const surveyingVisits = item.sVsTotal ?? 0;
    return {
      id: item.id ?? 0, name: item.milestone?.name ?? (item.id == null ? '—' : `#${item.id}`),
      boq, mc, purchaseOrders: item.pOsTotal ?? 0, variationOrders,
      surveyingVisits, savings: item.taskSavingsTotal ?? 0, expenses,
      // Total = MC + VOs + SV + Expenses (savings are not added); a hidden section leaves the total too (ICON-90).
      budget: boq, actual: expenses, total: ([['pmc', mc], ['vo', variationOrders], ['sv', surveyingVisits], ['exp', expenses]] as const)
        .reduce((sum, [key, amount]) => sum + (this.isCardSelected(key) ? amount : 0), 0), budgetPercentage: item.budgetPercentage ?? null,
    };
  }

  private buildSnapshot(translate: Translate): ProjectReportSnapshot {
    const data = this.details!;
    const stage = this.stage!;
    const project = data.project;
    const stageName = stage.milestone?.name ?? translate('projectReport.page.stageNumber', { id: stage.id ?? '—' });
    const tasks = stage.tasks ?? [];
    const mainContractors = stage.mainContractors ?? [];
    const variationOrders = stage.variationOrders ?? [];
    const advances = stage.advances ?? [];
    const images = [
      ...(data.images ?? []), ...(project?.images ?? []), ...(stage.images ?? []),
      ...tasks.flatMap((task) => task.images ?? []),
    ].filter((image) => !!image.fileUrl);
    const number = (items: Array<number | undefined>) => items.reduce<number>((sum, item) => sum + (item ?? 0), 0);
    const now = this.asOfDate;
    const startDate = project?.startDate ?? data.estimatedStartDate;
    const endDate = project?.endDate ?? data.estimatedEndDate;
    const elapsed = startDate ? Math.max(0, Math.floor((now.getTime() - startDate.getTime()) / 86_400_000)) : null;
    const remaining = endDate ? Math.max(0, Math.ceil((endDate.getTime() - now.getTime()) / 86_400_000)) : null;
    const taskCounts = {
      todo: tasks.filter((task) => String(task.status) === 'toDO').length,
      inProgress: tasks.filter((task) => String(task.status) === 'inProgress').length,
      review: tasks.filter((task) => String(task.status) === 'review').length,
      completed: tasks.filter((task) => String(task.status) === 'completed').length,
    };
    const currency = advances.find((advance) => advance.currency)?.currency ?? null;
    const monthlyPayment = data.agreementPayment?.monthlyPayment;
    const milestoneOrders = (data.milestones ?? [])
      .map((milestone) => milestone.order ?? 0)
      .filter((order) => order > 0);
    const currentMilestoneOrder = stage.milestone?.order ?? 0;
    const lastMilestoneOrder = Math.max(0, ...milestoneOrders);
    const milestoneProgressPercent = lastMilestoneOrder > 0 && currentMilestoneOrder > 0
      ? Math.min(100, (currentMilestoneOrder / lastMilestoneOrder) * 100)
      : 0;

    return {
      meta: { generatedAt: new Date(), generatedByName: 'System Administrator', failedSections: [], warnings: [] },
      cover: {
        projectName: project?.title ?? data.projectName ?? '—', projectNumber: project?.projectNumber ?? data.projectNumber ?? null,
        clientName: data.client?.contactPerson ?? null, location: [data.cityName, data.countryName].filter(Boolean).join(', ') || null,
        reportingPeriodLabel: stageName, asOfDate: now,
      },
      executiveSummary: {
        statusLabel: project?.status ? translate(`projectReport.status.${project.status}`) : '—', progressPercent: milestoneProgressPercent,
        startDate: startDate ?? null, endDate: endDate ?? null, daysElapsed: elapsed, daysRemaining: remaining,
        budget: project?.budget ?? null, contractValue: monthlyPayment?.amount ?? null,
        actualExpenditure: number((stage.expenses ?? []).map((expense) => expense.totalAmount)),
        committedAmount: number(mainContractors.map((contractor) => contractor.amount)),
        milestonesTotal: data.milestones?.length ?? 0, milestonesCompleted: null, risks: [],
      },
      agreement: {
        projectNumber: data.projectNumber ?? null, projectName: data.projectName ?? null, agreementDate: data.agreementDate ?? null,
        agreementTypeLabel: data.agreementTypeName ?? null, businessSector: data.businessSector ?? null,
        estimatedStartDate: data.estimatedStartDate ?? null, estimatedEndDate: data.estimatedEndDate ?? null,
        country: data.countryName ?? null, city: data.cityName ?? null, projectArea: data.projectArea ?? null,
        description: data.description ?? null, drillingQuantity: data.drillingQuantity ?? null,
        client: {
          contactPerson: data.client?.contactPerson ?? null, contactPersonPhone: data.client?.contactPersonNumber?.toString() ?? null,
          representerName: data.client?.representerName ?? null, representerPhone: data.client?.representerNameNumber?.toString() ?? null,
        },
        land: {
          plotNumber: data.landInformation?.plotNumber ?? null, directorate: data.landInformation?.directorate ?? null,
          village: data.landInformation?.village ?? null, basinName: data.landInformation?.basinName ?? null,
          basinNumber: data.landInformation?.basinNumber ?? null, floorNumber: data.landInformation?.floorNumber ?? null,
        },
        contract: {
          contractTypeLabel: data.agreementPayment?.contractTypeName ?? null, contractModelLabel: data.agreementPayment?.contractModelName ?? null,
          monthlyFees: monthlyPayment?.monthlyFees ?? null, percentageFees: monthlyPayment?.percentageFees ?? null,
        },
        services: (data.services ?? []).map((service) => service.serviceName).filter((name): name is string => !!name),
      },
      scope: {
        areas: (data.projectAreaUnits ?? []).map((area) => ({ annexName: area.annexName ?? '—', amount: area.amount ?? 0, unitName: area.unitName ?? null })),
        milestones: (data.milestones ?? []).map((milestone) => ({ order: milestone.order ?? 0, name: milestone.name ?? '—', description: milestone.description ?? null, statusLabel: null, stageLinked: milestone.id === stage.milestoneId })),
      },
      financial: {
        authorized: true, currencyLabel: currency, contractValue: monthlyPayment?.amount ?? null, budget: project?.budget ?? null,
        boqTotal: number((stage.boqs ?? []).map((boq) => boq.subTotal)), contractorCommitments: number(mainContractors.map((contractor) => contractor.amount)),
        contractorPaid: number(mainContractors.map((contractor) => contractor.totalPayments)), contractorRemaining: number(mainContractors.map((contractor) => (contractor.amount ?? 0) - (contractor.totalPayments ?? 0))),
        purchaseOrdersTotal: number((stage.purchaseOrders ?? []).map((order) => order.subTotal)), expensesTotal: number((stage.expenses ?? []).map((expense) => expense.totalAmount)),
        advancesTotal: number(advances.map((advance) => advance.amount)), advancesRemaining: number(advances.map((advance) => advance.remainingBalance)), ownerPaymentsTotal: project?.totalOfOwnerPayments ?? 0,
        variationOrdersApprovedTotal: number(variationOrders.filter((order) => String(order.status) === 'approved').map((order) => order.subTotal)),
        variationOrdersPendingTotal: number(variationOrders.filter((order) => String(order.status) === 'pending').map((order) => order.subTotal)),
        variationOrdersRejectedTotal: number(variationOrders.filter((order) => String(order.status) === 'rejected').map((order) => order.subTotal)),
        paymentClaimAuthorized: false, paymentClaimEstimateTotal: null, notes: [],
      },
      schedule: {
        plannedStart: startDate ?? null, plannedEnd: endDate ?? null, asOfDate: now, daysElapsed: elapsed, daysRemaining: remaining,
        taskCounts, stages: [{ name: stageName, typeLabel: stage.stageType ? translate(`projectReport.stageType.${stage.stageType}`) : '—' }],
        inProgressWork: tasks.filter((task) => String(task.status) === 'inProgress').map((task) => task.title ?? '—'),
        upcomingWork: tasks.filter((task) => String(task.status) === 'toDO').map((task) => task.title ?? '—'),
      },
      siteActivities: {
        tasks: tasks.map((task) => ({ title: task.title ?? '—', statusLabel: task.status ? translate(`projectReport.taskStatus.${task.status}`) : '—', typeLabel: task.taskTypeName ?? null, responsibility: task.responsibility ? String(task.responsibility) : null, startDate: task.startDate ?? null, endDate: task.endDate ?? null, subtaskCount: task.subTasks?.length ?? 0 })),
        surveyingVisits: (stage.surveyingVisits ?? []).map((visit) => ({ date: visit.visitDate ?? null, surveyor: visit.surveyor ?? null, purpose: visit.purpose ?? null, subTotal: visit.subTotal ?? null })),
      },
      documents: { photos: images.map((image) => ({ fileName: image.originalName ?? image.fileName ?? translate('projectReport.documents.photos'), dataUrl: image.fileUrl ?? null, relatedTo: stage.milestone?.name ?? null })), photosOmittedCount: 0 },
      signatures: {
        preparedByLabel: translate('projectReport.signatures.preparedBy'),
        reviewedByLabel: translate('projectReport.signatures.reviewedBy'),
        approvedByLabel: translate('projectReport.signatures.approvedBy'),
      },
    };
  }

  private injectStageDataTables(html: string, translate: Translate, language: ProjectReportLanguage): string {
    const fragment = `<div style="margin-top:36px;padding-top:22px;">${buildStageDataTablesHtml(this.stage!, this.enabledStageTables, this.details?.project?.paymentFlows ?? [], translate, language, this.stageEngineeringFees)}</div>`;
    const candidates = [html.indexOf('<section class="report-section" id="signatures"'), html.indexOf('<section class="report-section" id="documents"')].filter((index) => index !== -1);
    const insertAt = candidates.length ? Math.min(...candidates) : html.indexOf('<div class="report-footer">');
    return insertAt === -1 ? html.replace('</body>', `${fragment}</body>`) : `${html.slice(0, insertAt)}${fragment}${html.slice(insertAt)}`;
  }
}
