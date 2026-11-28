import { ReportExportCell, ReportExportModel } from '../models/report-export.model';
import { buildReportDocument, buildReportTitle, escapeHtml } from '../../../shared/utils/report-document.util';

export { escapeHtml } from '../../../shared/utils/report-document.util';

export interface ReportHtmlOptions {
  /** Best-effort CSS page-number footer (engine dependent). */
  pageNumbers?: boolean;
}

function alignToCss(alignment: string): string {
  if (alignment === 'end') {
    return 'end';
  }
  if (alignment === 'center') {
    return 'center';
  }
  return 'start';
}

function renderCell(cell: ReportExportCell | undefined, alignment: string): string {
  const text = cell ? escapeHtml(cell.text) : '';
  return `<td style="text-align:${alignToCss(alignment)}">${text}</td>`;
}

function renderRows(model: ReportExportModel): string {
  const alignments = model.columns.map((column) => column.alignment);

  if (model.groups && model.groups.length > 0) {
    return model.groups
      .map((group) => {
        const groupHeader =
          `<tr class="group-header"><td colspan="${model.columns.length}">` +
          `${escapeHtml(group.title)}</td></tr>`;
        const body = group.rows
          .map(
            (row) =>
              `<tr>${model.columns
                .map((_, index) => renderCell(row[index], alignments[index]))
                .join('')}</tr>`
          )
          .join('');
        const footer =
          group.summaries && group.summaries.length > 0
            ? `<tr class="group-footer"><td colspan="${model.columns.length}">${group.summaries
                .map((summary) => `${escapeHtml(summary.label)}: <strong>${escapeHtml(summary.value)}</strong>`)
                .join(' &nbsp;•&nbsp; ')}</td></tr>`
            : '';
        return groupHeader + body + footer;
      })
      .join('');
  }

  return model.rows
    .map(
      (row) =>
        `<tr>${model.columns
          .map((_, index) => renderCell(row[index], alignments[index]))
          .join('')}</tr>`
    )
    .join('');
}

/** Build a fully self-contained, print-optimized HTML document for a report. */
export function buildReportHtml(model: ReportExportModel, options: ReportHtmlOptions = {}): string {
  const generated = new Intl.DateTimeFormat(model.locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(model.generatedAt);

  const companyBlock =
    model.includeCompanyHeader && model.company
      ? `<div class="company">${
          model.company.logoDataUrl
            ? `<img class="logo" src="${escapeHtml(model.company.logoDataUrl)}" alt="" />`
            : ''
        }<span>${escapeHtml(model.company.name ?? '')}</span></div>`
      : '';

  const metaBlock =
    `<div class="meta">` +
    (model.includeGeneratedDate
      ? `<div><span class="label">${escapeHtml('Generated')}</span>: ${escapeHtml(generated)}</div>`
      : '') +
    (model.generatedBy ? `<div><span class="label">By</span>: ${escapeHtml(model.generatedBy)}</div>` : '') +
    `</div>`;

  const filtersBlock =
    model.includeFilters && model.filtersSummary.length > 0
      ? `<div class="filters"><div class="filters-title">Filters</div><ul>${model.filtersSummary
          .map((filter) => `<li><span class="label">${escapeHtml(filter.label)}</span>: ${escapeHtml(filter.value)}</li>`)
          .join('')}</ul></div>`
      : '';

  const summariesBlock =
    model.includeSummaries && model.summaries.length > 0
      ? `<div class="summaries">${model.summaries
          .map(
            (summary) =>
              `<div class="summary-item"><span class="s-label">${escapeHtml(summary.label)}</span>` +
              `<span class="s-value">${escapeHtml(summary.value)}</span></div>`
          )
          .join('')}</div>`
      : '';

  const headerRow = `<tr>${model.columns
    .map(
      (column) =>
        `<th style="text-align:${alignToCss(column.alignment)}">${escapeHtml(column.header)}</th>`
    )
    .join('')}</tr>`;

  const watermark = model.watermark
    ? `<div class="watermark">${escapeHtml(model.watermark)}</div>`
    : '';

  const signature = model.signature
    ? `<div class="signature"><div class="sig-line"></div><div class="sig-label">Signature</div></div>`
    : '';

  const footer = model.footerText ? `<div class="footer-text">${escapeHtml(model.footerText)}</div>` : '';

  const pageNumberCss = options.pageNumbers
    ? '@page { @bottom-center { content: "Page " counter(page) " / " counter(pages); font-size: 9px; color: var(--report-muted); } }'
    : '';

  return buildReportDocument({
    title: model.title,
    language: model.locale,
    rtl: model.rtl,
    orientation: model.orientation,
    styles: pageNumberCss,
    body: `
      <main class="report-export">
        ${watermark}
        <header class="report-overview">
          ${companyBlock}
          ${buildReportTitle(model.title)}
          ${model.description ? `<p>${escapeHtml(model.description)}</p>` : ''}
          ${metaBlock}
        </header>
        ${filtersBlock}
        ${summariesBlock}
        <table>
          <thead>${headerRow}</thead>
          <tbody>${renderRows(model)}</tbody>
        </table>
        ${signature}
        ${footer}
      </main>
    `,
  });
}
