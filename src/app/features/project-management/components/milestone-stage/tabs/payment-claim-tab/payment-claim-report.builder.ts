// ─────────────────────────────────────────────────────────────────────────────
// Payment Claim Report Builder
// Pure HTML-generation logic, completely decoupled from Angular.
// ─────────────────────────────────────────────────────────────────────────────

import { formatAppNumber } from '../../../../../../shared/pipes/app-number.pipe';
import { buildReportDocument, buildReportTitle, escapeHtml } from '../../../../../../shared/utils/report-document.util';

export interface ClaimReportSection {
  key: string;
  title: string;
  itemCount: number;
  total: number;
  badgeColor: string;
  headers: Array<{ text: string; align: 'left' | 'right' | 'center' }>;
  /** Pre-rendered <tr>…</tr> HTML rows */
  rows: string;
}

export interface ClaimReportLabels {
  reportTitle: string;
  dateLabel: string;
  confirmedLabel: string;
  grandTotalLabel: string;
  itemsLabel: string;
  footerText: string;
}

export interface ClaimReportOptions {
  lang: string;
  isRtl: boolean;
  isConfirmed: boolean;
  date: string;
  grandTotal: number;
  sections: ClaimReportSection[];
  labels: ClaimReportLabels;
}

// ─── Internal helpers ────────────────────────────────────────────────────────

function fmt(value: number): string {
  return formatAppNumber(value) ?? '0';
}

function buildSectionHtml(section: ClaimReportSection, itemsLabel: string): string {
  const headerHtml = section.headers
    .map(h => `<th${h.align !== 'left' ? ` class="${h.align}"` : ''}>${escapeHtml(h.text)}</th>`)
    .join('');

  return `
  <section class="report-section report-stage claim-section">
    <div class="section-header">
      <div class="section-header-left">
        <span class="section-badge" style="background:${section.badgeColor}">${escapeHtml(section.key)}</span>
        <div>
          <h2 class="section-title">${escapeHtml(section.title)}</h2>
          <div class="section-count">${section.itemCount} ${escapeHtml(itemsLabel)}</div>
        </div>
      </div>
      <span class="section-total">${fmt(section.total)}</span>
    </div>
    <table>
      <thead><tr>${headerHtml}</tr></thead>
      <tbody>${section.rows}</tbody>
    </table>
  </section>`;
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function buildClaimReport(options: ClaimReportOptions): string {
  const { lang, isRtl, isConfirmed, date, grandTotal, sections, labels } = options;


  const confirmedBadge = isConfirmed
    ? `<div class="confirmed-badge">&#128274; ${escapeHtml(labels.confirmedLabel)}</div>`
    : '';

  const sectionsHtml = sections
    .map(s => buildSectionHtml(s, labels.itemsLabel))
    .join('\n');

  return buildReportDocument({
    title: labels.reportTitle,
    language: lang,
    rtl: isRtl,
    body: `
      <main class="claim-report">
        <header class="report-overview">
          <div class="cover-company">Construction</div>
          ${buildReportTitle(labels.reportTitle)}
          <p>${escapeHtml(labels.dateLabel)} <strong>${escapeHtml(date)}</strong></p>
          ${confirmedBadge}
        </header>
        ${sectionsHtml}
        <div class="report-total">
          <strong>${escapeHtml(labels.grandTotalLabel)}</strong>
          <bdi>${fmt(grandTotal)}</bdi>
        </div>
        <div class="report-footer">${escapeHtml(labels.footerText)}</div>
      </main>
    `,
  });
}
