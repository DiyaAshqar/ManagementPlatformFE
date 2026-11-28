import { ProjectStageType } from '../../../../../../nswag/api-client';
import { formatAppNumber } from '../../../../../shared/pipes/app-number.pipe';
import { safeSum } from '../../../../reporting/utilities/report-calculation.utils';
import { escapeHtml } from '../../../../reporting/utilities/report-html.utils';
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
  const empty = (key: string) => `<p class="empty">${label(key)}</p>`;
  const fields = (items: [string, FieldValue][]) => `<dl>${items.map(([key, value]) =>
    `<div><dt>${label(key)}</dt><dd><bdi>${text(value)}</bdi></dd></div>`).join('')}</dl>`;
  const total = (key: string, amount: number) => `<div class="total"><strong>${label(key)}</strong><bdi>${text(money(amount))}</bdi></div>`;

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
    extraProjectFields: [string, FieldValue][] = [],
  ): string {
    const projectFields = fields([
      ['projectReport.cover.projectNumber', project?.projectNumber],
      ['projectReport.cover.client', project?.clientName],
      ['projectReport.summary.startDate', date(project?.startDate)],
      ['projectReport.summary.endDate', date(project?.endDate)],
      ...extraProjectFields,
    ]);
    const orderedSections = [...sections].sort((a, b) =>
      (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));
    const stageSections = orderedSections.map(section =>
      `<section><h2><bdi>${text(section.title)}</bdi></h2>${section.body}${total(stageTotalKey, safeSum(section.amounts, 3))}</section>`).join('');
    const reportTotal = safeSum(sections.flatMap(section => section.amounts), 3);
    const title = label(titleKey);
    return `<!doctype html>
<html lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  * { box-sizing: border-box; print-color-adjust: exact; }
  body { margin: 0 auto; max-width: 1100px; padding: clamp(1rem, 4vw, 2rem); color: #17243a; background: #fff; font: 14px/1.5 Tahoma, Arial, sans-serif; }
  h1, h2, h3, p, dl, dd { margin: 0; }
  h1 { font-size: 1.55rem; }
  h2 { font-size: 1.1rem; padding-block-end: 0.4rem; border-block-end: 2px solid #cfdbeb; break-after: avoid; }
  h3 { font-size: 0.98rem; margin-block-end: 0.5rem; }
  .report-header { padding-block-end: 1rem; border-block-end: 2px solid #245285; }
  .project-name { color: #245285; font-weight: 700; margin-block: 0.25rem 0.8rem; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr)); gap: 0.6rem 1rem; }
  dt { color: #4c5d73; font-size: 0.8rem; }
  dd { font-weight: 600; overflow-wrap: anywhere; }
  section { margin-block-start: 1.4rem; }
  article { margin-block: 0.75rem; border: 1px solid #cfdbeb; border-radius: 0.55rem; }
  article header { padding: 0.7rem 0.85rem; background: #f2f6fb; break-inside: avoid; break-after: avoid; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 0.82rem; }
  thead { display: table-header-group; }
  th, td { padding: 0.55rem 0.45rem; border-block-start: 1px solid #cfdbeb; text-align: start; vertical-align: top; overflow-wrap: anywhere; }
  th { background: #f8fafc; }
  td { white-space: pre-wrap; }
  .amount { text-align: end; }
  tr { break-inside: avoid; }
  .empty { padding: 0.8rem; color: #4c5d73; }
  .total { display: flex; gap: 1rem; justify-content: space-between; padding: 0.55rem 0.85rem; background: #edf3fa; break-inside: avoid; }
  footer { margin-block-start: 1.4rem; border-block-start: 2px solid #245285; font-weight: 700; }
  @media print { body { max-width: none; padding: 0; } }
</style></head>
<body>
  <header class="report-header"><h1>${title}</h1><p class="project-name"><bdi>${text(project?.title)}</bdi></p>${projectFields}</header>
  ${stageSections || empty('projectReport.stageReport.noReportStages')}
  <footer>${total(reportTotalKey, reportTotal)}</footer>
</body></html>`;
  }

  return { translate, text, money, date, fields, table, empty, render };
}
