import { ExpensesReportDto } from '../../../../../../nswag/api-client';
import { ProjectReportLanguage } from '../models/project-report.model';
import { ReportOption } from '../stage-report-page/report-options';
import { createProjectStageReportDocument, projectStageLabel } from '../utilities/project-stage-report-document.util';

const expenseColumns = [
  'projectTabs.expenses.columns.date',
  'projectTabs.expenses.columns.expenseNo',
  'projectTabs.expenses.list.totalAmount',
  'projectTabs.expenses.columns.notes',
  'common.status',
  'dialogs.contractorPayment.chequeNo',
  'supplierStatementReport.chequeDate',
  'projectTabs.expenses.columns.paid',
];

function expenseStatusLabel(status: string | undefined, translate: (key: string) => string): string | undefined {
  switch (status?.trim().toLowerCase()) {
    case 'open': return translate('supplierStatementReport.statusOpen');
    case 'paid': return translate('projectTabs.expenses.columns.paid');
    case 'paidbycheck':
    case 'paidbycheque': return translate('supplierStatementReport.statusPaidByCheque');
    default: return status;
  }
}

export function buildSupplierStatementReportHtml(
  report: ExpensesReportDto,
  supplier: ReportOption,
  language: ProjectReportLanguage,
  translations: Record<string, unknown>,
): string {
  const { translate, money, date, table, render } = createProjectStageReportDocument(language, translations);
  const sections = (report.stages ?? []).map(stage => {
    const expenses = (stage.expenses ?? []).filter(expense => expense.supplierId == null || expense.supplierId === supplier.value);
    const rows = expenses.map(expense => [
      date(expense.expenseDate),
      expense.expenseNo,
      money(expense.totalAmount),
      expense.notes,
      expenseStatusLabel(expense.status, translate),
      expense.checkNumber,
      date(expense.checkDate),
      expense.paid == null ? undefined : translate(expense.paid ? 'common.yes' : 'common.no'),
    ]);
    return {
      title: projectStageLabel(stage.milestoneName, stage.stageType, stage.id, translate),
      order: stage.milestoneOrder,
      body: table(expenseColumns, rows, 'supplierStatementReport.noExpenses', 2),
      amounts: expenses.map(expense => expense.totalAmount ?? 0),
    };
  });

  return render('supplierStatementReport.title', report.project, sections,
    'supplierStatementReport.stageTotal', 'projectTabs.expenses.list.totalAmount',
    { extraProjectFields: [['projectTabs.expenses.columns.supplier', supplier.label]] },
  );
}
