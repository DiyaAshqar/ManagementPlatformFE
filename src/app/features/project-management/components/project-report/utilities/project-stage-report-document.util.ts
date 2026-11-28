import { ProjectStageType } from '../../../../../../nswag/api-client';
import { formatAppNumber } from '../../../../../shared/pipes/app-number.pipe';
import { safeSum } from '../../../../reporting/utilities/report-calculation.utils';
import { buildReportDocument, buildReportTitle, escapeHtml } from '../../../../../shared/utils/report-document.util';
import { ProjectReportLanguage } from '../models/project-report.model';
import { resolveTranslationKey } from './project-report-translate.util';

interface ReportProject {
  title?: string;
  projectNumber?: string;
  clientName?: string;
  startDate?: Date;
  endDate?: Date;
}

interface ReportSection {
  title: string;
  body: string;
  amounts: number[];
  order?: number;
}

type FieldValue = string | number | null | undefined;

interface ReportOverview {
  extraProjectFields?: [string, FieldValue][];
  summaryFields?: [string, FieldValue][];
}

export function projectStageLabel(
  milestoneName: string | undefined,
  type: ProjectStageType | undefined,
  id: number | undefined,
  translate: (key: string) => string,
): string {
  if (milestoneName?.trim()) return milestoneName;
  if (type === ProjectStageType.Preparing) return translate('projectDetail.tabs.preparing');
  if (type === ProjectStageType.Excavation) return translate('projectDetail.tabs.excavation');
  const label = translate('projectReport.stageReport.stage');
  return id == null ? label : `${label} #${id}`;
}

export function createProjectStageReportDocument(
  language: ProjectReportLanguage,
  translations: Record<string, unknown>,
) {
  const translate = (key: string) => resolveTranslationKey(translations, key);
  const label = (key: string) => escapeHtml(translate(key));
  const text = (value: FieldValue) => {
    const displayValue = value == null ? '' : String(value);
    return escapeHtml(displayValue.trim() ? displayValue : '—');
  };
  const money = (value?: number) => formatAppNumber(value) ?? '—';
  const dateFormat = new Intl.DateTimeFormat(language === 'ar' ? 'ar-JO' : 'en-GB', { dateStyle: 'medium' });
  const date = (value?: Date) => value && Number.isFinite(value.getTime()) ? dateFormat.format(value) : '—';
  const empty = (key: string) => `<p class="empty-state">${label(key)}</p>`;
  const fields = (items: [string, FieldValue][]) => `<dl class="report-facts">${items.map(([key, value]) =>
    `<div><dt>${label(key)}</dt><dd><bdi>${text(value)}</bdi></dd></div>`).join('')}</dl>`;
  const total = (key: string, amount: number) => `<div class="report-total"><strong>${label(key)}</strong><bdi>${text(money(amount))}</bdi></div>`;

  function table(columnKeys: string[], rows: FieldValue[][], emptyKey: string, amountColumn: number): string {
    if (!rows.length) return empty(emptyKey);
    const headers = columnKeys.map(key => `<th scope="col">${label(key)}</th>`).join('');
    const body = rows.map(row => `<tr>${row.map((value, index) =>
      `<td${index === amountColumn ? ' class="amount"' : ''}><bdi>${text(value)}</bdi></td>`).join('')}</tr>`).join('');
    return `<table><thead><tr>${headers}</tr></thead><tbody>${body}</tbody></table>`;
  }

  function render(
    titleKey: string,
    project: ReportProject | undefined,
    sections: ReportSection[],
    stageTotalKey: string,
    reportTotalKey: string,
    { extraProjectFields = [], summaryFields = [] }: ReportOverview = {},
  ): string {
    const projectFields = fields([
      ['projectReport.cover.projectNumber', project?.projectNumber],
      ['projectReport.cover.client', project?.clientName],
      ['projectReport.summary.startDate', date(project?.startDate)],
      ['projectReport.summary.endDate', date(project?.endDate)],
      ...extraProjectFields,
    ]);
    const hasSummary = summaryFields.length > 0;
    const overviewFields = hasSummary
      ? `<div class="ledger-block">${projectFields}${fields(summaryFields)}</div>`
      : projectFields;
    const orderedSections = [...sections].sort((a, b) =>
      (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));
    const stageSections = orderedSections.map(section =>
      `<section class="report-section report-stage"><h2><bdi>${text(section.title)}</bdi></h2>${section.body}${total(stageTotalKey, safeSum(section.amounts, 3))}</section>`).join('');
    const reportTotal = safeSum(sections.flatMap(section => section.amounts), 3);
    const title = translate(titleKey);
    return buildReportDocument({
      title,
      language,
      orientation: 'landscape',
      body: `
        <header class="report-overview${hasSummary ? ' report-overview-boxed' : ''}">
          ${buildReportTitle(title, project?.title)}${overviewFields}
        </header>
        ${stageSections || empty('projectReport.stageReport.noReportStages')}
        <footer class="report-footer">${total(reportTotalKey, reportTotal)}</footer>
      `,
    });
  }

  return { translate, text, money, date, fields, table, empty, render };
}
