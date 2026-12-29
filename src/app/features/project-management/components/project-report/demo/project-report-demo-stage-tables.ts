import { ProjectPaymentFlowDetailsDto, ProjectStageDetailsDto, TaskDetailsDto } from '../../../../../../nswag/api-client';
import { Translate } from '../builders/project-report.builder';
import { ProjectReportLanguage } from '../models/project-report.model';
import { escapeHtml } from '../../../../reporting/utilities/report-html.utils';
import { formatReportDate, formatReportNumber } from '../utilities/project-report-calculations.util';

/**
 * Renders every raw data category (BOQ, Main Contractors, Purchase Orders,
 * Surveying Visits, Variation Orders, Expenses, Tasks) for the demo's one
 * real Milestone Stage ("تحضيرات", project stage #48) as its own
 * color-coded, stacked table — a literal transcription of the real API
 * responses, not folded into the formal report's narrative sections. Demo
 * page only; the shared `ProjectReportSnapshot` model / production mapper
 * are untouched.
 */

const AR = 'ar' as const;

interface Column {
  text: string;
  align?: 'start' | 'end' | 'center';
}

function esc(value: string): string {
  return escapeHtml(value);
}

function n(value: number, decimals = 2): string {
  return formatReportNumber(value, decimals);
}

function d(value: Date): string {
  return formatReportDate(value, AR);
}

function tableBlock(
  color: string,
  badge: string,
  title: string,
  subtitle: string,
  columns: Column[],
  rows: string[][],
  totalLabel: string,
  totalValue: string
): string {
  const head = `<thead><tr>${columns
    .map((c) => `<th style="text-align:${c.align ?? 'start'}">${esc(c.text)}</th>`)
    .join('')}</tr></thead>`;
  const body = `<tbody>${rows
    .map(
      (row) =>
        `<tr>${row.map((value, i) => `<td style="text-align:${columns[i]?.align ?? 'start'}">${value}</td>`).join('')}</tr>`
    )
    .join('')}</tbody>`;

  return `<div class="sdt-block" style="border-inline-start-color:${color}">
    <div class="sdt-head" style="background:color-mix(in srgb, ${color} 10%, transparent)">
      <span class="sdt-badge" style="background:${color}">${esc(badge)}</span>
      <div class="sdt-head-text">
        <div class="sdt-title" style="color:${color}">${esc(title)}</div>
        <div class="sdt-subtitle">${esc(subtitle)}</div>
      </div>
      <div class="sdt-total" style="color:${color}">
        <span class="sdt-total-label">${esc(totalLabel)}</span>
        <span class="sdt-total-value">${totalValue}</span>
      </div>
    </div>
    <table class="sdt-table">${head}${body}</table>
  </div>`;
}

const SHARED_SECTION_HEADER_COLOR = 'var(--report-category-task)';

/** Keeps the Scope of Work, Tasks, and Savings Items headers visually identical. */
function sharedSectionHeaderBlock(
  badge: string,
  title: string,
  subtitle: string,
  columns: Column[],
  rows: string[][],
  totalLabel: string,
  totalValue: string
): string {
  return tableBlock(SHARED_SECTION_HEADER_COLOR, badge, title, subtitle, columns, rows, totalLabel, totalValue);
}
function buildBoq(): string {
  const rows: string[][] = [
    ['1', esc('Concrete'), esc('باطون تجهيزات غرف العمال والمستودعات'), esc('m³'), esc('شركة محمد ثلجي وشركاؤه'), n(3, 0), n(46), `<b>${n(138)}</b>`],
    ['2', esc('blocks'), esc('بناء طوب غرف العمال والحارس والمستودع'), esc('piece'), esc('شركة محمد ثلجي وشركاؤه'), n(3000, 0), n(0.26), `<b>${n(780)}</b>`],
    ['3', esc('caravan'), esc('توريد وتجهيزات الموقع بالكرفان وطابعة خاصة وتمديداته الكهروميكانيكية بقيمة 1600 دينار'), esc('piece'), esc('شركة محمد ثلجي وشركاؤه'), n(1, 0), n(0), `<b>${n(0)}</b>`],
    ['4', esc('Concrete'), esc('eeeeeeeeeee'), esc('m²'), esc('Darwish Company'), n(2, 0), n(2), `<b>${n(4)}</b>`],
    ['5', esc('Concrete'), esc('twwerwerwe'), esc('m²'), esc('Darwish Company'), n(3, 0), n(3), `<b>${n(9)}</b>`],
    ['6', esc('Concrete'), esc('erere'), esc('m³'), esc('Darwish Company'), n(22, 0), n(4), `<b>${n(88)}</b>`],
  ];
  return tableBlock(
    'var(--report-category-boq)',
    'BOQ',
    'كشف الكميات — Bill of Quantities',
    'المواد والكميات لهذه المرحلة (6 عناصر)',
    [
      { text: '#', align: 'center' },
      { text: 'المادة' },
      { text: 'الوصف' },
      { text: 'الوحدة' },
      { text: 'المقاول' },
      { text: 'الكمية الفعلية', align: 'end' },
      { text: 'سعر الوحدة', align: 'end' },
      { text: 'المجموع الفرعي', align: 'end' },
    ],
    rows,
    'الإجمالي',
    n(1019)
  );
}

const DUTY_TYPE_NAMES: Record<number, string> = {
  1: 'جبسوم بورد فلات',
  2: 'جبسوم بورد شراشف',
  3: 'جبسوم بورد قواطع',
  4: 'فولس سيلنج',
  5: 'جبسوم بورد بروفايل',
  6: 'جبسوم بورد ماجناتيك',
  7: 'جبسوم بورد فرزات',
};

const DUTY_RESPONSIBILITY_NAMES: Record<number, string> = {
  1: 'المقاول',
  2: 'المالك',
  3: 'الاستشاري',
  4: 'مشترك',
  5: 'المهندس',
};

const DUTY_UNIT_NAMES: Record<number, string> = {
  1: 'm²',
  2: 'm³',
  3: 'kg',
  4: 'ton',
  5: 'piece',
  6: 'ML',
  7: 'liter',
  8: 'day',
  9: 'hour',
  10: 'set',
};

const DUTY_MATERIAL_NAMES: Record<number, string> = {
  2: 'Steel Rebar',
  19: 'زجاج سيكوريت',
};

const DUTY_SUPPLIER_NAMES: Record<number, string> = {
  1: 'Materials Supplier Co.',
  2: 'Construction Supply Ltd.',
};

function buildPmc(): string {
  // Master: ProjectMainContractor. Detail: its ProjectMainContractorPayments
  // and its ProjectMainContractorDuty line items (the BOQ-like commitments
  // that make up the contract). Both are linked by contract ID, since one
  // contractor may hold multiple contracts.
  interface ContractorDuty {
    dutyTypeId: number;
    dutyResponsibilityId: number;
    unitId: number;
    quantity: number;
    price: number;
    subTotal: number;
    supplierId: number | null;
    materialId: number | null;
    expenseNumber: string | null;
  }

  const contractors = [
    {
      id: 14,
      name: 'شركة محمد ثلجي وشركاؤه',
      type: 'مقاول عظم',
      startDate: new Date(2026, 4, 4),
      endDate: new Date(2026, 4, 9),
      amount: 8000,
      payments: [
        { date: new Date(2026, 4, 9), amount: 8000, method: 'شيك', receiptNo: '541', notes: 'دفعة اولى' },
        { date: new Date(2026, 6, 7), amount: 500, method: 'تحويل بنكي', receiptNo: '898HJU', notes: 'test' },
      ],
      duties: [
        { dutyTypeId: 2, dutyResponsibilityId: 1, unitId: 1, quantity: 11, price: 16, subTotal: 176, supplierId: 2, materialId: 2, expenseNumber: 't-255' },
        { dutyTypeId: 2, dutyResponsibilityId: 3, unitId: 1, quantity: 11, price: 50, subTotal: 550, supplierId: null, materialId: null, expenseNumber: null },
        { dutyTypeId: 4, dutyResponsibilityId: 2, unitId: 2, quantity: 12, price: 11, subTotal: 132, supplierId: null, materialId: null, expenseNumber: null },
        { dutyTypeId: 1, dutyResponsibilityId: 2, unitId: 1, quantity: 3434, price: 2, subTotal: 6868, supplierId: 1, materialId: 19, expenseNumber: '6868NN' },
      ] as ContractorDuty[],
    },
    {
      id: 16,
      name: 'جهاد الشويكي.',
      type: 'مقاول كهرباء',
      startDate: new Date(2026, 5, 24),
      endDate: new Date(2026, 5, 23),
      amount: 3,
      payments: [],
      duties: [
        { dutyTypeId: 2, dutyResponsibilityId: 1, unitId: 2, quantity: 795, price: 461, subTotal: 366495, supplierId: null, materialId: null, expenseNumber: null },
      ] as ContractorDuty[],
    },
    {
      id: 17,
      name: 'شركة محمد ثلجي وشركاؤه',
      type: 'مقاول عظم',
      startDate: new Date(2026, 6, 8),
      endDate: new Date(2026, 6, 21),
      amount: 7878,
      payments: [],
      duties: [] as ContractorDuty[],
    },
  ];

  const rows = contractors
    .map((contractor, index) => {
      const totalPaid = contractor.payments.reduce((total, payment) => total + payment.amount, 0);
      const balance = contractor.amount - totalPaid;
      const paymentDetail = contractor.payments.length
        ? `<details class="sdt-master-detail"${index === 0 ? ' open' : ''}>
            <summary>عرض الدفعات (${contractor.payments.length})</summary>
            <div class="sdt-detail-summary">
              <span>إجمالي المدفوع: <b>${n(totalPaid)}</b></span>
              <span class="${balance < 0 ? 'sdt-negative' : ''}">الرصيد المتبقي: <b>${n(balance)}</b></span>
            </div>
            <table class="sdt-detail-table">
              <thead><tr><th>#</th><th>تاريخ الدفعة</th><th>المبلغ المدفوع</th><th>طريقة الدفع</th><th>رقم السند</th><th>ملاحظات</th></tr></thead>
              <tbody>${contractor.payments
                .map(
                  (payment, paymentIndex) =>
                    `<tr><td>${paymentIndex + 1}</td><td>${d(payment.date)}</td><td><b>${n(payment.amount)}</b></td><td>${esc(payment.method)}</td><td>${esc(payment.receiptNo)}</td><td>${esc(payment.notes)}</td></tr>`
                )
                .join('')}</tbody>
            </table>
          </details>`
        : `<span class="sdt-no-details">لا توجد دفعات مسجلة</span>`;

      const totalDuties = contractor.duties.reduce((total, duty) => total + duty.subTotal, 0);
      const dutyDetail = contractor.duties.length
        ? `<details class="sdt-master-detail">
            <summary>عرض التزامات المقاول (${contractor.duties.length})</summary>
            <div class="sdt-detail-summary">
              <span>إجمالي الالتزامات: <b>${n(totalDuties)}</b></span>
            </div>
            <table class="sdt-detail-table">
              <thead><tr><th>#</th><th>البند</th><th>المسؤولية</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>المجموع الفرعي</th><th>المورد</th><th>المادة</th><th>رقم المصروف المرتبط</th></tr></thead>
              <tbody>${contractor.duties
                .map(
                  (duty, dutyIndex) =>
                    `<tr><td>${dutyIndex + 1}</td><td>${esc(DUTY_TYPE_NAMES[duty.dutyTypeId] ?? String(duty.dutyTypeId))}</td><td>${esc(DUTY_RESPONSIBILITY_NAMES[duty.dutyResponsibilityId] ?? String(duty.dutyResponsibilityId))}</td><td>${esc(DUTY_UNIT_NAMES[duty.unitId] ?? String(duty.unitId))}</td><td>${n(duty.quantity, 0)}</td><td>${n(duty.price)}</td><td><b>${n(duty.subTotal)}</b></td><td>${duty.supplierId === null ? '—' : esc(DUTY_SUPPLIER_NAMES[duty.supplierId] ?? String(duty.supplierId))}</td><td>${duty.materialId === null ? '—' : esc(DUTY_MATERIAL_NAMES[duty.materialId] ?? String(duty.materialId))}</td><td>${duty.expenseNumber ? esc(duty.expenseNumber) : '—'}</td></tr>`
                )
                .join('')}</tbody>
            </table>
          </details>`
        : `<span class="sdt-no-details">لا توجد التزامات مسجلة</span>`;

      return `<tr class="sdt-master-row">
          <td style="text-align:center">${index + 1}</td>
          <td>${esc(contractor.name)}</td>
          <td>${esc(contractor.type)}</td>
          <td>${d(contractor.startDate)}</td>
          <td>${d(contractor.endDate)}</td>
          <td style="text-align:end">${n(contractor.amount)}</td>
          <td style="text-align:end"><b>${n(totalPaid)}</b></td>
        </tr>
        <tr class="sdt-detail-row"><td colspan="7">${paymentDetail}${dutyDetail}</td></tr>`;
    })
    .join('');
  const contractorsTotalPaid = contractors.reduce(
    (total, contractor) => total + contractor.payments.reduce((paid, payment) => paid + payment.amount, 0),
    0,
  );

  return `<div class="sdt-block" style="border-inline-start-color:var(--report-category-pmc)">
    <div class="sdt-head" style="background:#16a34a1a">
      <span class="sdt-badge" style="background:var(--report-category-pmc)">PMC</span>
      <div class="sdt-head-text">
        <div class="sdt-title" style="color:var(--report-category-pmc)">المقاولون الرئيسيون — Main Contractors</div>
        <div class="sdt-subtitle">العقد هو السجل الرئيسي؛ افتح صف التفاصيل للاطلاع على دفعاته والتزاماته (${contractors.length} عقود)</div>
      </div>
      <div class="sdt-total" style="color:var(--report-category-pmc)"><span class="sdt-total-label">إجمالي المدفوع</span><span class="sdt-total-value">${n(contractorsTotalPaid)}</span></div>
    </div>
    <table class="sdt-table">
      <thead><tr><th>#</th><th>المقاول</th><th>نوع العقد</th><th>تاريخ البدء</th><th>تاريخ الانتهاء</th><th style="text-align:end">قيمة العقد</th><th style="text-align:end">إجمالي المدفوعات</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}
function buildPo(): string {
  const rows: string[][] = [
    ['1', `<span class="sdt-code">32432</span>`, esc('Building Materials Inc.'), esc('SSDFSDF'), n(343), `<b>${n(343)}</b>`, esc('قيد الانتظار')],
    ['2', `<span class="sdt-code">3243243333</span>`, esc('Materials Supplier Co.'), esc('SDFSDFSD'), n(45454), `<b>${n(45454)}</b>`, esc('قيد الانتظار')],
    ['3', `<span class="sdt-code">44</span>`, esc('Building Materials Inc.'), esc('werwer'), n(77), `<b>${n(77)}</b>`, esc('قيد الانتظار')],
  ];
  return tableBlock(
    'var(--report-category-po)',
    'PO',
    'أوامر الشراء — Purchase Orders',
    'أوامر الشراء الصادرة لهذه المرحلة (3 عناصر)',
    [
      { text: '#', align: 'center' },
      { text: 'رقم الأمر' },
      { text: 'المورد' },
      { text: 'الوصف' },
      { text: 'السعر', align: 'end' },
      { text: 'المجموع الفرعي', align: 'end' },
      { text: 'الحالة' },
    ],
    rows,
    'الإجمالي',
    n(45874)
  );
}

function buildSv(): string {
  const rows: string[][] = [
    ['1', d(new Date(2026, 5, 8)), esc('ibrahim'), esc('test'), n(4, 0), n(220), `<b>${n(880)}</b>`, esc('قيد التنفيذ')],
    ['2', d(new Date(2026, 5, 30)), esc('werwe'), esc('wrwewr'), n(3, 0), n(44), `<b>${n(132)}</b>`, esc('مجدولة')],
  ];
  return tableBlock(
    'var(--report-category-sv)',
    'SV',
    'زيارات المساحة — Surveying Visits',
    'زيارات المساحة المسجّلة لهذه المرحلة (2 عنصر)',
    [
      { text: '#', align: 'center' },
      { text: 'تاريخ الزيارة' },
      { text: 'المساح' },
      { text: 'الغرض' },
      { text: 'الكمية', align: 'end' },
      { text: 'سعر الوحدة', align: 'end' },
      { text: 'المجموع الفرعي', align: 'end' },
      { text: 'الحالة' },
    ],
    rows,
    'الإجمالي',
    n(1012)
  );
}

function buildVo(): string {
  const rows: string[][] = [
    [
      '1',
      `<span class="sdt-code">vo-0032026-2</span>`,
      esc('wrwe'),
      esc('werwerew'),
      n(3, 0),
      n(34244),
      `<b>${n(102732)}</b>`,
      `${d(new Date(2026, 6, 21))} → ${d(new Date(2026, 6, 30))}`,
      esc('معتمد'),
    ],
  ];
  return tableBlock(
    'var(--report-category-vo)',
    'VO',
    'أوامر التغيير — Variation Orders',
    'أوامر التغيير المسجّلة لهذه المرحلة (1 عنصر)',
    [
      { text: '#', align: 'center' },
      { text: 'رقم الأمر' },
      { text: 'العنوان' },
      { text: 'الوصف' },
      { text: 'الكمية', align: 'end' },
      { text: 'السعر', align: 'end' },
      { text: 'المجموع الفرعي', align: 'end' },
      { text: 'فترة التنفيذ' },
      { text: 'الحالة' },
    ],
    rows,
    'الإجمالي',
    n(102732)
  );
}

function buildExp(): string {
  const lockedBadge = `<span class="sdt-lock">مقفلة</span>`;
  const rows: string[][] = [
    ['1', esc('xxxx'), d(new Date(2026, 6, 10)), esc('مؤسسة مهدي عيران المركزية'), esc('Auto generated from project main contractor duty'), n(22, 0), n(324), `<b>${n(7128)}</b>`, esc('متاح')],
    ['2', esc('3434'), d(new Date(2026, 6, 8)), esc('Trade House LLC'), esc('Auto generated from project main contractor duty'), n(34, 0), n(2), `<b>${n(68)}</b>`, `${esc('متاح')} ${lockedBadge}`],
    ['3', esc('2222222'), d(new Date(2026, 6, 5)), esc('المتأهب'), esc('test'), n(1030.123, 3), n(21.01), `<b>${n(21644.94)}</b>`, esc('متاح')],
    ['4', esc('t-255'), d(new Date(2026, 6, 10)), esc('Construction Supply Ltd.'), esc('Auto generated from project main contractor duty'), n(11, 0), n(16), `<b>${n(176)}</b>`, `${esc('متاح')} ${lockedBadge}`],
    ['5', esc('877'), d(new Date(2026, 4, 14)), esc('عمران الحاج'), esc('مياه تعبئة لتجهيزات المشروع'), n(1, 0), n(23), `<b>${n(23)}</b>`, `${esc('متاح')} ${lockedBadge}`],
    ['6', esc('5081'), d(new Date(2026, 5, 24)), esc('عماد محمد عبد اللطيف صالح'), esc('قرطاسية'), n(1, 0), n(26.2), `<b>${n(26.2)}</b>`, `${esc('متاح')} ${lockedBadge}`],
    ['7', esc('1241'), d(new Date(2026, 4, 14)), esc('Materials Supplier Co.'), esc('طوب غرفة العمال, غرفة المقاول,'), n(1350, 0), n(0.26), `<b>${n(351)}</b>`, esc('متاح')],
    ['8', esc('001'), d(new Date(2026, 4, 9)), esc('المملكة'), esc('باطون تجهيزات غرف العمال والمستودعات'), n(3, 0), n(46), `<b>${n(138)}</b>`, esc('متاح')],
    ['9', esc('1216'), d(new Date(2026, 4, 5)), esc('Materials Supplier Co.'), esc('شركة المتأهبة'), n(3000, 0), n(0.26), `<b>${n(780)}</b>`, esc('متاح')],
    ['10', esc('0000'), d(new Date(2026, 4, 4)), esc('Materials Supplier Co.'), esc('كرفان'), n(1, 0), n(0), `<b>${n(0)}</b>`, esc('متاح')],
  ];
  return tableBlock(
    'var(--report-category-exp)',
    'EXP',
    'المصروفات — Expenses',
    'المصروفات المسجّلة لهذه المرحلة (10 عناصر)، وسم "مقفلة" يعني أنّها مغطاة بسلفة',
    [
      { text: '#', align: 'center' },
      { text: 'رقم المصروف' },
      { text: 'التاريخ' },
      { text: 'المورد' },
      { text: 'الملاحظات' },
      { text: 'الكمية', align: 'end' },
      { text: 'سعر الوحدة', align: 'end' },
      { text: 'المجموع', align: 'end' },
      { text: 'الحالة' },
    ],
    rows,
    'الإجمالي',
    n(30335.14)
  );
}

const TASK_STATUS_LABELS: Record<string, string> = {
  todo: 'لم تبدأ',
  inProgress: 'قيد التنفيذ',
  review: 'قيد المراجعة',
  done: 'مكتملة',
};

const TASK_PRIORITY_LABELS: Record<number, string> = {
  0: 'منخفضة',
  1: 'متوسطة',
  2: 'عالية',
  3: 'حرجة',
};

const TASK_RESPONSIBILITY_LABELS: Record<string, string> = {
  supplier: 'مورّد',
  contractor: 'مقاول',
};

/** Renders actual owner payments returned by `data.project.paymentFlows`. */
function buildOwnerPayments(items: readonly ProjectPaymentFlowDetailsDto[], t: Translate, language: ProjectReportLanguage): string {
  const rows = items.map((item, index) => [
    String(index + 1),
    `<b>${numberValue(item.cash)}</b>`,
    value(item.currencyAbb),
    value(item.paymentMethodName),
    value(item.notes),
    dateValue(item.createdAt, language),
  ]);

  return tableBlock(
    'var(--report-category-owner)',
    'OWN',
    t('projectReport.page.cards.ownerPayment.title'),
    t('projectReport.page.recordsCount', { count: items.length }),
    [
      { text: '#', align: 'center' },
      { text: t('projectReport.page.tableColumns.amount'), align: 'end' },
      { text: t('projectReport.page.tableColumns.currency') },
      { text: t('projectReport.page.tableColumns.paymentMethod') },
      { text: t('projectReport.page.tableColumns.notes') },
      { text: t('projectReport.page.tableColumns.createdAt') },
    ],
    rows,
    t('common.total'),
    n(total(items.map((item) => item.cash)))
  );
}

export type StageDataTableKey = 'boq' | 'pmc' | 'po' | 'sv' | 'vo' | 'exp' | 'task' | 'scopeOfWork' | 'save' | 'ownerPayment' | 'wir';

export interface StageDataTableOption {
  key: StageDataTableKey;
  badge: string;
  color: string;
  icon: string;
}

export const STAGE_DATA_TABLE_OPTIONS: StageDataTableOption[] = [
  { key: 'boq', badge: 'BOQ', color: 'var(--report-category-boq)', icon: 'pi-list' },
  { key: 'pmc', badge: 'PMC', color: 'var(--report-category-pmc)', icon: 'pi-building' },
  { key: 'po', badge: 'PO', color: 'var(--report-category-po)', icon: 'pi-shopping-cart' },
  { key: 'sv', badge: 'SV', color: 'var(--report-category-sv)', icon: 'pi-map-marker' },
  { key: 'vo', badge: 'VO', color: 'var(--report-category-vo)', icon: 'pi-file-edit' },
  { key: 'exp', badge: 'EXP', color: 'var(--report-category-exp)', icon: 'pi-wallet' },
  { key: 'task', badge: 'TASK', color: 'var(--report-category-task)', icon: 'pi-check-square' },
  { key: 'scopeOfWork', badge: 'SOW', color: 'var(--report-category-scope)', icon: 'pi-star' },
  { key: 'save', badge: 'SAVE', color: 'var(--report-category-savings)', icon: 'pi-percentage' },
  { key: 'ownerPayment', badge: 'OWN', color: 'var(--report-category-owner)', icon: 'pi-wallet' },
  { key: 'wir', badge: 'WIR', color: 'var(--report-category-owner)', icon: 'pi-verified' },
];

const value = (input: string | number | undefined | null): string => input === undefined || input === null || input === '' ? '—' : esc(String(input));
const numberValue = (input: number | undefined | null, decimals = 2): string => input === undefined || input === null ? '—' : n(input, decimals);

function localizedValue(input: string | number | undefined | null, prefix: string, translate: Translate): string {
  if (input == null || input === '') return '—';
  const key = `${prefix}.${input}`;
  const label = translate(key);
  return value(label === key ? input : label);
}
const dateValue = (input: Date | undefined | null, language: ProjectReportLanguage): string => input ? formatReportDate(input, language) : '—';
const periodValue = (start: Date | undefined | null, end: Date | undefined | null, language: ProjectReportLanguage): string => start || end ? `${dateValue(start, language)} → ${dateValue(end, language)}` : '—';
const total = (values: Array<number | undefined>): number => values.reduce<number>((sum, item) => sum + (item ?? 0), 0);

function buildDynamicBoq(stage: ProjectStageDetailsDto, t: Translate): string {
  const items = stage.boqs ?? [];
  return tableBlock('var(--report-category-boq)', 'BOQ', t('projectReport.page.cards.boq.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.material') }, { text: t('projectReport.page.tableColumns.description') }, { text: t('projectReport.page.tableColumns.unit') }, { text: t('projectReport.page.tableColumns.contractor') }, { text: t('projectReport.page.tableColumns.actualQuantity'), align: 'end' }, { text: t('projectReport.page.tableColumns.unitPrice'), align: 'end' }, { text: t('projectReport.page.tableColumns.total'), align: 'end' }],
    items.map((item, index) => [String(index + 1), value(item.materialName), value(item.description), value(item.unitName), value(item.constructorName ?? item.supplierName), numberValue(item.actualQuantity, 0), numberValue(item.actualPrice), `<b>${numberValue(item.subTotal)}</b>`]),
    t('common.total'), n(total(items.map((item) => item.subTotal))));
}

function buildDynamicContractors(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.mainContractors ?? [];
  return tableBlock('var(--report-category-pmc)', 'PMC', t('projectReport.page.cards.pmc.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.contractor') }, { text: t('projectReport.page.tableColumns.contractType') }, { text: t('projectReport.page.tableColumns.period') }, { text: t('projectReport.page.tableColumns.contractValue'), align: 'end' }, { text: t('projectReport.page.tableColumns.paid'), align: 'end' }, { text: t('projectReport.page.tableColumns.remaining'), align: 'end' }],
    items.map((item, index) => [String(index + 1), value(item.constructorName), value(item.contractorTypeName), periodValue(item.startDate, item.endDate, language), numberValue(item.amount), numberValue(item.totalPayments), `<b>${numberValue((item.amount ?? 0) - (item.totalPayments ?? 0))}</b>`]),
    t('projectTabs.contractorPayment.totalPaid'), n(total(items.map((item) => item.totalPayments))));
}

function buildDynamicPurchaseOrders(stage: ProjectStageDetailsDto, t: Translate): string {
  const items = stage.purchaseOrders ?? [];
  return tableBlock('var(--report-category-po)', 'PO', t('projectReport.page.cards.po.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.orderNo') }, { text: t('projectReport.page.tableColumns.supplier') }, { text: t('projectReport.page.tableColumns.description') }, { text: t('projectReport.page.tableColumns.unit') }, { text: t('projectReport.page.tableColumns.price'), align: 'end' }, { text: t('projectReport.page.tableColumns.total'), align: 'end' }, { text: t('projectReport.page.tableColumns.status') }],
    items.map((item, index) => [String(index + 1), `<span class="sdt-code">${value(item.poNumber)}</span>`, value(item.supplierName), value(item.description), value(item.unitName), numberValue(item.price), `<b>${numberValue(item.subTotal)}</b>`, localizedValue(item.status, 'projectReport.page.tableStatus', t)]),
    t('common.total'), n(total(items.map((item) => item.subTotal))));
}

function buildDynamicVisits(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.surveyingVisits ?? [];
  return tableBlock('var(--report-category-sv)', 'SV', t('projectReport.page.cards.sv.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.visitDate') }, { text: t('projectReport.page.tableColumns.surveyor') }, { text: t('projectReport.page.tableColumns.purpose') }, { text: t('projectReport.page.tableColumns.quantity'), align: 'end' }, { text: t('projectReport.page.tableColumns.unit') }, { text: t('projectReport.page.tableColumns.price'), align: 'end' }, { text: t('projectReport.page.tableColumns.total'), align: 'end' }],
    items.map((item, index) => [String(index + 1), dateValue(item.visitDate, language), value(item.surveyor), value(item.purpose), numberValue(item.quantity, 0), value(item.unitName), numberValue(item.price), `<b>${numberValue(item.subTotal)}</b>`]),
    t('common.total'), n(total(items.map((item) => item.subTotal))));
}

function buildDynamicVariations(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.variationOrders ?? [];
  return tableBlock('var(--report-category-vo)', 'VO', t('projectReport.page.cards.vo.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.orderNo') }, { text: t('projectReport.page.tableColumns.item') }, { text: t('projectReport.page.tableColumns.description') }, { text: t('projectReport.page.tableColumns.quantity'), align: 'end' }, { text: t('projectReport.page.tableColumns.price'), align: 'end' }, { text: t('projectReport.page.tableColumns.total'), align: 'end' }, { text: t('projectReport.page.tableColumns.implementationPeriod') }, { text: t('projectReport.page.tableColumns.status') }],
    items.map((item, index) => [String(index + 1), `<span class="sdt-code">${value(item.voNumber)}</span>`, value(item.item), value(item.description), numberValue(item.quantity, 0), numberValue(item.price), `<b>${numberValue(item.subTotal)}</b>`, periodValue(item.effectedDateStart, item.effectedDateEnd, language), localizedValue(item.status, 'projectReport.page.tableStatus', t)]),
    t('common.total'), n(total(items.map((item) => item.subTotal))));
}

function buildDynamicExpenses(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.expenses ?? [];
  return tableBlock('var(--report-category-exp)', 'EXP', t('projectReport.page.cards.exp.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.expenseNo') }, { text: t('projectReport.page.tableColumns.date') }, { text: t('projectReport.page.tableColumns.supplier') }, { text: t('projectReport.page.tableColumns.notes') }, { text: t('projectReport.page.tableColumns.total'), align: 'end' }, { text: t('projectReport.page.tableColumns.status') }],
    items.map((item, index) => [String(index + 1), value(item.expenseNo), dateValue(item.expenseDate, language), value(item.supplierName), value(item.notes), `<b>${numberValue(item.totalAmount)}</b>`, `${localizedValue(item.status, 'projectReport.page.tableStatus', t)}${item.isLocked ? ` <span class="sdt-lock">${esc(t('projectReport.page.locked'))}</span>` : ''}`]),
    t('common.total'), n(total(items.map((item) => item.totalAmount))));
}

const taskColumns = (t: Translate): Column[] => [{ text: '#' }, { text: t('projectReport.page.tableColumns.title') }, { text: t('projectReport.page.tableColumns.description') }, { text: t('projectReport.page.tableColumns.assignee') }, { text: t('projectReport.page.tableColumns.itemType') }, { text: t('projectReport.page.tableColumns.responsibility') }, { text: t('projectReport.page.tableColumns.mainContractor') }, { text: t('projectReport.page.tableColumns.period') }];

function taskRows(items: readonly TaskDetailsDto[], language: ProjectReportLanguage, t: Translate): string[][] {
  return items.map((item, index) => [String(index + 1), value(item.title), value(item.description), value(item.assignToName), value(item.taskTypeName), localizedValue(item.responsibility, 'projectReport.responsibility', t), value(item.projectMainContractorName), periodValue(item.startDate, item.endDate, language)]);
}

function buildDynamicTasks(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.tasks ?? [];
  return sharedSectionHeaderBlock('TASK', t('projectReport.page.cards.task.title'), t('projectReport.page.recordsCount', { count: items.length }), taskColumns(t), taskRows(items, language, t), t('common.total'), String(items.length));
}

function buildDynamicScopeOfWork(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.scopeOfWorkTasks ?? [];
  return sharedSectionHeaderBlock('SOW', t('projectReport.page.cards.scopeOfWork.title'), t('projectReport.page.recordsCount', { count: items.length }), taskColumns(t), taskRows(items, language, t), t('common.total'), String(items.length));
}

function buildDynamicSavingItems(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.savingItemTasks ?? [];
  return sharedSectionHeaderBlock('SAVE', t('projectReport.page.cards.save.title'), t('projectReport.page.recordsCount', { count: items.length }), taskColumns(t), taskRows(items, language, t), t('common.total'), String(items.length));
}

function buildDynamicWirs(stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage): string {
  const items = stage.wirs ?? [];
  return tableBlock('var(--report-category-owner)', 'WIR', t('projectReport.page.cards.wir.title'), t('projectReport.page.recordsCount', { count: items.length }),
    [{ text: '#' }, { text: t('projectReport.page.tableColumns.wirNo') }, { text: t('projectReport.page.tableColumns.title') }, { text: t('projectReport.page.tableColumns.contractor') }, { text: t('projectReport.page.tableColumns.assignee') }, { text: t('projectReport.page.tableColumns.inspectionDate') }, { text: t('projectReport.page.tableColumns.location') }, { text: t('projectReport.page.tableColumns.checklistItems') }, { text: t('projectReport.page.tableColumns.status') }],
    items.map((item, index) => [String(index + 1), `<span class="sdt-code">${value(item.wirNo)}</span>`, value(item.title), value(item.constructorName), value(item.assignedToName), dateValue(item.inspectionDate, language), value([item.levelName, item.zoneName, item.gridReference].filter(Boolean).join(' / ')), String(item.checklistItems?.length ?? 0), localizedValue(item.status, 'projectReport.page.tableStatus', t)]),
    t('common.total'), String(items.length));
}

/** Grand total of the stage's shown cost tables: MCs (paid) + VOs + SVs + Expenses — each using the same figure as its table header. */
function buildStageCostSummary(stage: ProjectStageDetailsDto, enabledKeys: ReadonlySet<StageDataTableKey>, t: Translate): string {
  const allParts: { key: StageDataTableKey; badge: string; color: string; label: string; amount: number }[] = [
    { key: 'pmc', badge: 'PMC', color: 'var(--report-category-pmc)', label: t('projectReport.page.contractorPayments'), amount: total((stage.mainContractors ?? []).map((item) => item.totalPayments)) },
    { key: 'vo', badge: 'VO', color: 'var(--report-category-vo)', label: t('projectReport.page.cards.vo.title'), amount: total((stage.variationOrders ?? []).map((item) => item.subTotal)) },
    { key: 'sv', badge: 'SV', color: 'var(--report-category-sv)', label: t('projectReport.page.cards.sv.title'), amount: total((stage.surveyingVisits ?? []).map((item) => item.subTotal)) },
    { key: 'exp', badge: 'EXP', color: 'var(--report-category-exp)', label: t('projectReport.page.cards.exp.title'), amount: total((stage.expenses ?? []).map((item) => item.totalAmount)) },
  ];
  const parts = allParts.filter((part) => enabledKeys.has(part.key));
  if (!parts.length) return '';
  const grandTotal = total(parts.map((part) => part.amount));
  const cells = parts
    .map((part) => `<div class="sdt-sum-item" style="border-top-color:${part.color}">
        <span class="sdt-badge" style="background:${part.color}">${part.badge}</span>
        <span class="sdt-sum-label">${esc(part.label)}</span>
        <span class="sdt-sum-value">${n(part.amount)}</span>
      </div>`)
    .join('<span class="sdt-sum-op">+</span>');

  return `<div class="sdt-block sdt-summary" style="border-inline-start-color:var(--report-heading)">
    <div class="sdt-head" style="background:var(--report-accent-surface)">
      <span class="sdt-badge" style="background:var(--report-heading)">SUM</span>
      <div class="sdt-head-text">
        <div class="sdt-title" style="color:var(--report-heading)">${esc(t('projectReport.page.stageCosts'))}</div>
        <div class="sdt-subtitle">${esc(t('projectReport.page.stageCostsDescription'))}</div>
      </div>
      <div class="sdt-total" style="color:var(--report-heading)"><span class="sdt-total-label">${esc(t('projectReport.page.grandTotal'))}</span><span class="sdt-total-value">${n(grandTotal)}</span></div>
    </div>
    <div class="sdt-sum-row">${cells}<span class="sdt-sum-op">=</span><div class="sdt-sum-item sdt-sum-grand"><span class="sdt-sum-label">${esc(t('projectReport.page.grandTotal'))}</span><span class="sdt-sum-value">${n(grandTotal)}</span></div></div>
  </div>`;
}

export interface EngineeringFeesSection {
  rate: number;
  base: number;
  amount: number;
}

function buildEngineeringFees(fees: EngineeringFeesSection, t: Translate): string {
  return tableBlock('var(--report-category-scope)', 'FEE', t('projectReport.page.engineeringFees', { rate: fees.rate }), t('projectReport.page.engineeringFeesDescription'),
    [{ text: t('projectReport.page.tableColumns.feeBase') }, { text: t('projectReport.page.tableColumns.feeRate'), align: 'end' }, { text: t('projectReport.page.tableColumns.feeAmount'), align: 'end' }],
    [[n(fees.base), `${esc(String(fees.rate))}%`, `<b>${n(fees.amount)}</b>`]],
    t('common.total'), n(fees.amount));
}

const DYNAMIC_BUILDERS: Record<StageDataTableKey, (stage: ProjectStageDetailsDto, t: Translate, language: ProjectReportLanguage, ownerPayments: readonly ProjectPaymentFlowDetailsDto[]) => string> = {
  boq: buildDynamicBoq, pmc: buildDynamicContractors, po: buildDynamicPurchaseOrders, sv: buildDynamicVisits,
  vo: buildDynamicVariations, exp: buildDynamicExpenses, task: buildDynamicTasks,
  scopeOfWork: buildDynamicScopeOfWork, save: buildDynamicSavingItems, ownerPayment: (_stage, t, language, ownerPayments) => buildOwnerPayments(ownerPayments, t, language), wir: buildDynamicWirs,
};

export function buildStageDataTablesHtml(stage: ProjectStageDetailsDto, enabledKeys: ReadonlySet<StageDataTableKey>, ownerPayments: readonly ProjectPaymentFlowDetailsDto[], t: Translate, language: ProjectReportLanguage, engineeringFees: EngineeringFeesSection | null = null): string {
  const stageName = stage.milestone?.name ?? t('projectReport.page.stageNumber', { id: stage.id ?? '—' });
  const blocks = STAGE_DATA_TABLE_OPTIONS.filter((option) => enabledKeys.has(option.key)).map((option) => DYNAMIC_BUILDERS[option.key](stage, t, language, ownerPayments)).join('');
  return `<div class="sdt-wrap"><h1>${esc(t('projectReport.page.stageDataTitle', { stage: stageName }))}</h1><p class="sdt-wrap-subtitle">${esc(t('projectReport.page.stageDataDescription'))}</p>${blocks}${engineeringFees ? buildEngineeringFees(engineeringFees, t) : ''}${buildStageCostSummary(stage, enabledKeys, t)}</div>`;
}
