import { buildReportDocument, buildReportTitle, escapeHtml } from '../../../../../shared/utils/report-document.util';
import { ProjectReportConfig, ProjectReportSectionKey, ProjectReportSnapshot } from '../models/project-report.model';
import { formatReportDate, formatReportNumber, formatReportPercent } from '../utilities/project-report-calculations.util';

export type Translate = (key: string, params?: Record<string, unknown>) => string;

const DASH = '—';

function esc(value: string | null | undefined): string {
  return value ? escapeHtml(value) : '';
}

function cell(value: string | null | undefined): string {
  return value ? escapeHtml(value) : DASH;
}

function num(value: number | null | undefined): string {
  return value === null || value === undefined ? DASH : formatReportNumber(value);
}

function date(value: Date | null | undefined, language: ProjectReportConfig['language']): string {
  return value ? formatReportDate(value, language) : DASH;
}

function section(id: string, title: string, body: string): string {
  return `<section class="report-section" id="${id}"><h2>${esc(title)}</h2>${body}</section>`;
}

function restrictedNotice(t: Translate): string {
  return `<p class="restricted">${esc(t('projectReport.common.restricted'))}</p>`;
}

function kpiCard(label: string, value: string): string {
  return `<div class="kpi-card"><span class="kpi-label">${esc(label)}</span><span class="kpi-value">${value}</span></div>`;
}

function factsTable(rows: Array<[string, string]>): string {
  return `<table class="facts-table">${rows
    .map(([label, value]) => `<tr><th style="text-align:start">${esc(label)}</th><td>${value}</td></tr>`)
    .join('')}</table>`;
}

// ── Section builders ─────────────────────────────────────────────────────────

/** The company logo/name masthead — rendered ahead of the Executive Summary, before the rest of the cover page. */
function buildCoverHeader(config: ProjectReportConfig, t: Translate): string {
  const logo =
    config.includeCompanyHeader && config.companyLogoDataUrl
      ? `<img class="cover-logo" src="${esc(config.companyLogoDataUrl)}" alt="" />`
      : '';
  const companyName = config.includeCompanyHeader ? `<div class="cover-company">${esc(t('projectReport.cover.companyName'))}</div>` : '';

  return `<div class="cover-header-page"><div class="cover-header">${logo}${companyName}</div></div>`;
}

/** The rest of the cover page (title, project name, report type, meta table) — rendered after the Executive Summary. */
function buildCoverBody(snapshot: ProjectReportSnapshot, config: ProjectReportConfig, t: Translate): string {
  const { cover } = snapshot;
  const confidentialBadge = config.confidential
    ? `<div class="confidential-badge">${esc(t('projectReport.cover.confidential'))}</div>`
    : '';

  const rows: Array<[string, string]> = [
    [t('projectReport.cover.projectNumber'), cell(cover.projectNumber)],
    [t('projectReport.cover.client'), cell(cover.clientName)],
    [t('projectReport.cover.location'), cell(cover.location)],
    [t('projectReport.cover.asOf'), date(cover.asOfDate, config.language)],
    [t('projectReport.cover.generatedAt'), date(snapshot.meta.generatedAt, config.language)],
    [t('projectReport.cover.generatedBy'), cell(snapshot.meta.generatedByName)],
  ];

  return `<div class="cover-page">
    ${confidentialBadge}
    ${buildReportTitle(t('projectReport.cover.title'), cover.projectName)}
    <div class="cover-report-type">${esc(t(`projectReport.reportTypes.${config.type}`))}</div>
    <table class="cover-meta">
      ${rows.map(([label, value]) => `<tr><th style="text-align:start">${esc(label)}</th><td>${value}</td></tr>`).join('')}
    </table>
  </div>`;
}

function buildExecutiveSummary(snapshot: ProjectReportSnapshot, config: ProjectReportConfig, t: Translate): string {
  const s = snapshot.executiveSummary;
  const cards = [
    kpiCard(t('projectReport.summary.status'), esc(s.statusLabel)),
    kpiCard(t('projectReport.summary.startDate'), date(s.startDate, config.language)),
    kpiCard(t('projectReport.summary.endDate'), date(s.endDate, config.language)),
    kpiCard(t('projectReport.summary.daysElapsed'), s.daysElapsed === null ? DASH : String(s.daysElapsed)),
    kpiCard(t('projectReport.summary.daysRemaining'), s.daysRemaining === null ? DASH : String(s.daysRemaining)),
    kpiCard(t('projectReport.summary.progress'), formatReportPercent(s.progressPercent)),
    kpiCard(t('projectReport.summary.actualExpenditure'), num(s.actualExpenditure)),
    kpiCard(t('projectReport.summary.committedAmount'), num(s.committedAmount)),
    kpiCard(t('projectReport.summary.milestonesTotal'), String(s.milestonesTotal)),
    kpiCard(t('projectReport.summary.milestonesCompleted'), s.milestonesCompleted === null ? DASH : String(s.milestonesCompleted)),
  ].join('');

  return section(
    'executive-summary',
    t('projectReport.sections.executiveSummary'),
    `<div class="kpi-grid">${cards}</div>`
  );
}

/** Renders the agreement's own facts (steps 1-2 of the wizard) plus the scope areas/milestones (steps 3-4). */
function buildAgreement(snapshot: ProjectReportSnapshot, config: ProjectReportConfig, t: Translate): string {
  const a = snapshot.agreement;
  const { areas, milestones } = snapshot.scope;

  const facts = factsTable([
    [t('projectReport.agreement.projectNumber'), cell(a.projectNumber)],
    [t('projectReport.agreement.projectName'), cell(a.projectName)],
    [t('projectReport.agreement.agreementDate'), date(a.agreementDate, config.language)],
    [t('projectReport.agreement.agreementType'), cell(a.agreementTypeLabel)],
    [t('projectReport.agreement.businessSector'), cell(a.businessSector)],
    [t('projectReport.agreement.estimatedStartDate'), date(a.estimatedStartDate, config.language)],
    [t('projectReport.agreement.estimatedEndDate'), date(a.estimatedEndDate, config.language)],
    [t('projectReport.agreement.country'), cell(a.country)],
    [t('projectReport.agreement.city'), cell(a.city)],
    [t('projectReport.agreement.projectArea'), num(a.projectArea)],
    [t('projectReport.agreement.drillingQuantity'), num(a.drillingQuantity)],
    [t('projectReport.agreement.description'), cell(a.description)],
  ]);

  const infoGrid = `<div class="ledger-grid">
    <div class="ledger-block">
      <h3>${esc(t('projectReport.agreement.client.title'))}</h3>
      ${factsTable([
        [t('projectReport.agreement.client.contactPerson'), cell(a.client.contactPerson)],
        [t('projectReport.agreement.client.contactPersonPhone'), cell(a.client.contactPersonPhone)],
        [t('projectReport.agreement.client.representerName'), cell(a.client.representerName)],
        [t('projectReport.agreement.client.representerPhone'), cell(a.client.representerPhone)],
      ])}
    </div>
    <div class="ledger-block">
      <h3>${esc(t('projectReport.agreement.land.title'))}</h3>
      ${factsTable([
        [t('projectReport.agreement.land.plotNumber'), a.land.plotNumber === null ? DASH : String(a.land.plotNumber)],
        [t('projectReport.agreement.land.directorate'), cell(a.land.directorate)],
        [t('projectReport.agreement.land.village'), cell(a.land.village)],
        [t('projectReport.agreement.land.basinName'), cell(a.land.basinName)],
        [t('projectReport.agreement.land.basinNumber'), a.land.basinNumber === null ? DASH : String(a.land.basinNumber)],
        [t('projectReport.agreement.land.floorNumber'), a.land.floorNumber === null ? DASH : String(a.land.floorNumber)],
      ])}
    </div>
    <div class="ledger-block">
      <h3>${esc(t('projectReport.agreement.contract.title'))}</h3>
      ${factsTable([
        [t('projectReport.agreement.contract.contractType'), cell(a.contract.contractTypeLabel)],
        [t('projectReport.agreement.contract.contractModel'), cell(a.contract.contractModelLabel)],
        [t('projectReport.agreement.contract.monthlyFees'), num(a.contract.monthlyFees)],
        ...(config.includePercentageFees
          ? ([
              [
                t('projectReport.agreement.contract.percentageFees'),
                a.contract.percentageFees === null ? DASH : `${formatReportNumber(a.contract.percentageFees)}%`,
              ],
            ] as Array<[string, string]>)
          : []),
      ])}
    </div>
  </div>`;

  const servicesBlock =
    a.services.length > 0
      ? `<h3>${esc(t('projectReport.agreement.services'))}</h3><div class="chip-list">${a.services
          .map((s) => `<span class="chip">${esc(s)}</span>`)
          .join('')}</div>`
      : '';

  const areasBlock =
    areas.length > 0
      ? `<h3>${esc(t('projectReport.agreement.areas'))}</h3><table>
        <thead><tr>
          <th>${esc(t('projectReport.agreement.areaColumns.annex'))}</th>
          <th>${esc(t('projectReport.agreement.areaColumns.amount'))}</th>
          <th>${esc(t('projectReport.agreement.areaColumns.unit'))}</th>
        </tr></thead>
        <tbody>${areas
          .map((row) => `<tr><td>${esc(row.annexName)}</td><td>${num(row.amount)}</td><td>${cell(row.unitName)}</td></tr>`)
          .join('')}</tbody>
      </table>`
      : `<h3>${esc(t('projectReport.agreement.areas'))}</h3><p class="empty-state">${esc(t('projectReport.agreement.noAreas'))}</p>`;

  const milestonesBlock =
    milestones.length > 0
      ? `<h3>${esc(t('projectReport.agreement.milestones'))}</h3><table>
        <thead><tr>
          <th>${esc(t('projectReport.agreement.milestoneColumns.order'))}</th>
          <th>${esc(t('projectReport.agreement.milestoneColumns.name'))}</th>
          <th>${esc(t('projectReport.agreement.milestoneColumns.description'))}</th>
        </tr></thead>
        <tbody>${milestones
          .slice()
          .sort((x, y) => x.order - y.order)
          .map((row) => `<tr><td>${row.order}</td><td>${esc(row.name)}</td><td>${cell(row.description)}</td></tr>`)
          .join('')}</tbody>
      </table>`
      : `<h3>${esc(t('projectReport.agreement.milestones'))}</h3><p class="empty-state">${esc(t('projectReport.agreement.noMilestones'))}</p>`;

  return section(
    'agreement',
    t('projectReport.sections.agreement'),
    `${facts}${infoGrid}${servicesBlock}${areasBlock}${milestonesBlock}`
  );
}

function buildFinancial(snapshot: ProjectReportSnapshot, t: Translate): string {
  const f = snapshot.financial;
  if (!f.authorized) {
    return section('financial', t('projectReport.sections.financial'), restrictedNotice(t));
  }

  const currencySuffix = f.currencyLabel ? ` ${esc(f.currencyLabel)}` : '';
  const ledger = (label: string, value: string) =>
    `<div class="ledger-row"><span>${esc(label)}</span><span class="ledger-value">${value}${currencySuffix}</span></div>`;

  const ledgers = `<div class="ledger-grid">
    <div class="ledger-block">
      <h3>${esc(t('projectReport.financial.contractAndBudget'))}</h3>
      ${ledger(t('projectReport.financial.contractValue'), num(f.contractValue))}
      ${ledger(t('projectReport.financial.budget'), num(f.budget))}
    </div>
    <div class="ledger-block">
      <h3>${esc(t('projectReport.financial.procurementAndWork'))}</h3>
      ${ledger(t('projectReport.financial.boqTotal'), num(f.boqTotal))}
      ${ledger(t('projectReport.financial.contractorCommitments'), num(f.contractorCommitments))}
      ${ledger(t('projectReport.financial.contractorPaid'), num(f.contractorPaid))}
      ${ledger(t('projectReport.financial.contractorRemaining'), num(f.contractorRemaining))}
      ${ledger(t('projectReport.financial.purchaseOrdersTotal'), num(f.purchaseOrdersTotal))}
    </div>
    <div class="ledger-block">
      <h3>${esc(t('projectReport.financial.cashAndAdvances'))}</h3>
      ${ledger(t('projectReport.financial.expensesTotal'), num(f.expensesTotal))}
      ${ledger(t('projectReport.financial.advancesTotal'), num(f.advancesTotal))}
      ${ledger(t('projectReport.financial.advancesRemaining'), num(f.advancesRemaining))}
      ${ledger(t('projectReport.financial.ownerPaymentsTotal'), num(f.ownerPaymentsTotal))}
    </div>
    <div class="ledger-block">
      <h3>${esc(t('projectReport.financial.variationOrders'))}</h3>
      ${ledger(t('projectReport.financial.voApproved'), num(f.variationOrdersApprovedTotal))}
      ${ledger(t('projectReport.financial.voPending'), num(f.variationOrdersPendingTotal))}
      ${ledger(t('projectReport.financial.voRejected'), num(f.variationOrdersRejectedTotal))}
    </div>
  </div>`;

  const claimBlock = f.paymentClaimAuthorized
    ? `<div class="ledger-block claim-block">
        <h3>${esc(t('projectReport.financial.paymentClaimEstimate'))}</h3>
        ${ledger(t('projectReport.financial.paymentClaimEstimateTotal'), num(f.paymentClaimEstimateTotal))}
        <p class="note">${esc(t('projectReport.financial.paymentClaimEstimateNote'))}</p>
      </div>`
    : '';

  const notes =
    f.notes.length > 0
      ? `<ul class="notes-list">${f.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`
      : '';

  return section('financial', t('projectReport.sections.financial'), `${ledgers}${claimBlock}${notes}`);
}

function buildDocuments(snapshot: ProjectReportSnapshot, config: ProjectReportConfig, t: Translate): string {
  const d = snapshot.documents;
  const showPhotos = config.includePhotos;

  const photosBlock = showPhotos
    ? d.photos.length > 0
      ? `<div class="photo-grid">${d.photos
          .map(
            (p) =>
              `<figure class="photo-card"><img src="${esc(p.dataUrl ?? '')}" alt="${esc(p.fileName)}" /><figcaption>${esc(p.fileName)}${
                p.relatedTo ? ` — ${esc(p.relatedTo)}` : ''
              }</figcaption></figure>`
          )
          .join('')}</div>${
          d.photosOmittedCount > 0
            ? `<p class="note">${esc(t('projectReport.documents.morePhotosOmitted', { count: d.photosOmittedCount }))}</p>`
            : ''
        }`
      : `<p class="empty-state">${esc(t('projectReport.documents.noPhotos'))}</p>`
    : '';

  return section(
    'documents',
    t('projectReport.sections.documents'),
    `${showPhotos ? `<h3>${esc(t('projectReport.documents.photos'))}</h3>${photosBlock}` : ''}`
  );
}

function buildSignatures(snapshot: ProjectReportSnapshot, config: ProjectReportConfig, t: Translate): string {
  const sig = snapshot.signatures;
  const block = (label: string) => `<div class="signature-block"><div class="signature-line"></div><span class="signature-label">${esc(label)}</span><span class="signature-date">${esc(t('projectReport.signatures.date'))}</span></div>`;
  return section(
    'signatures',
    t('projectReport.sections.signatures'),
    `<div class="signature-row">
      ${block(sig.preparedByLabel)}
      ${block(sig.reviewedByLabel)}
      ${config.includeSignatures ? block(sig.approvedByLabel) : ''}
    </div>`
  );
}

// ── Public API ────────────────────────────────────────────────────────────────

export function buildProjectReportHtml(
  snapshot: ProjectReportSnapshot,
  config: ProjectReportConfig,
  sections: Set<ProjectReportSectionKey>,
  t: Translate
): string {
  const parts: string[] = [];
  if (sections.has('cover')) {
    parts.push(buildCoverHeader(config, t));
    parts.push(buildCoverBody(snapshot, config, t));
  }
  if (sections.has('executiveSummary')) {
    parts.push(buildExecutiveSummary(snapshot, config, t));
  }
  if (sections.has('agreement')) {
    parts.push(buildAgreement(snapshot, config, t));
  }
  // financial: (config.includeFinancial ? buildFinancial(snapshot, t) : '') — disabled: commented out, not removed — re-enable when ready
  if (sections.has('documents') && config.includePhotos) {
    parts.push(buildDocuments(snapshot, config, t));
  }
  if (sections.has('signatures')) {
    parts.push(buildSignatures(snapshot, config, t));
  }

  const body = parts.join('\n');

  const footer = `<div class="report-footer">${esc(
    t('projectReport.footer.generated', {
      date: formatReportDate(snapshot.meta.generatedAt, config.language),
      user: snapshot.meta.generatedByName,
    })
  )}</div>`;

  return buildReportDocument({
    title: `${t('projectReport.cover.title')} — ${snapshot.cover.projectName}`,
    language: config.language,
    body: `${body}\n${footer}`,
  });
}
