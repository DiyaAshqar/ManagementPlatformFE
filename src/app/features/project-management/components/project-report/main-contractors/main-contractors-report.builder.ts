import {
  ClassificationProjectMainContractor,
  MainContractorReportDto,
  MainContractorReportPaymentDto,
} from '../../../../../../nswag/api-client';
import { safeSum } from '../../../../reporting/utilities/report-calculation.utils';
import { ProjectReportLanguage } from '../models/project-report.model';
import { ReportOption } from '../stage-report-page/report-options';
import { createProjectStageReportDocument, projectStageLabel } from '../utilities/project-stage-report-document.util';

const paymentColumns = ['paymentDate', 'paidAmount', 'notes', 'receiptNo', 'paymentMethod', 'chequeNo', 'transferRef']
  .map(key => `dialogs.contractorPayment.${key}`);

export function buildMainContractorsReportHtml(
  report: MainContractorReportDto,
  selectedContractor: ReportOption,
  language: ProjectReportLanguage,
  translations: Record<string, unknown>,
): string {
  const { translate, money, date, fields, table, empty, render } = createProjectStageReportDocument(language, translations);
  const stages = (report.stages ?? []).map(stage => ({
    stage,
    contracts: (stage.mainContractors ?? []).filter(contract =>
      contract.constructorId == null || contract.constructorId === selectedContractor.value),
  }));
  const contracts = stages.flatMap(stage => stage.contracts);
  const contractorName = contracts.map(contract => contract.constructorName?.trim()).find(Boolean) ?? selectedContractor.label;
  const contractorType = contracts.map(contract => contract.contractorTypeName?.trim()).find(Boolean)
    ?? contracts.find(contract => contract.contractorTypeId != null)?.contractorTypeId;
  const classifiedContract = contracts.find(contract => contract.classificationName?.trim() || contract.classification != null);
  const classification = classifiedContract?.classificationName?.trim() || translate(
    classifiedContract?.classification === ClassificationProjectMainContractor.MainContractor ? 'dialogs.contractor.classificationMain'
      : classifiedContract?.classification === ClassificationProjectMainContractor.SubContractor ? 'dialogs.contractor.classificationSub'
        : 'dialogs.contractor.classificationUnclassified',
  );

  const paymentMethodLabel = ({ paymentMethod, paymentMethodId }: MainContractorReportPaymentDto) => {
    const name = paymentMethod?.name;
    switch (name?.trim().toLowerCase()) {
      case 'cash': return translate('projectTabs.contractorPayment.methodCash');
      case 'cheque': return translate('projectTabs.contractorPayment.methodCheque');
      case 'transfer':
      case 'banktransfer':
      case 'bank transfer': return translate('projectTabs.contractorPayment.methodBankTransfer');
      default: return name || paymentMethod?.id || paymentMethodId;
    }
  };

  const sections = stages.map(({ stage, contracts }) => {
    const contractorTotals: number[] = [];
    const contractors = contracts.map(contractor => {
      const payments = contractor.payments ?? [];
      const paid = contractor.totalPayments ?? safeSum(payments.map(payment => payment.paidAmount ?? 0), 3);
      contractorTotals.push(paid);
      const details = fields([
        ['dialogs.contractor.contractAmount', money(contractor.amount)],
        ['projectTabs.contractorPayment.totalPaid', money(paid)],
        ['dialogs.contractor.startDate', date(contractor.startDate)],
        ['dialogs.contractor.endDate', date(contractor.endDate)],
      ]);
      const rows = payments.map(payment => [
        date(payment.paymentDate), money(payment.paidAmount), payment.notes, payment.receiptNo,
        paymentMethodLabel(payment), payment.chequeNo, payment.transferReferenceNumber,
      ]);
      return `<article class="stage-contract"><header>${details}</header>${table(
        paymentColumns, rows, 'projectTabs.contractorPayment.emptyMessage', 1,
      )}</article>`;
    }).join('');
    return {
      title: projectStageLabel(stage.milestoneName, stage.stageType, stage.id, translate),
      order: stage.milestoneOrder,
      body: contractors || empty('projectTabs.projectMainContractor.emptyMessage'),
      amounts: contractorTotals,
    };
  });

  return render('mainContractorReport.title', report.project, sections, 'mainContractorReport.stageTotal', 'projectTabs.contractorPayment.totalPaid', {
    summaryFields: [
      ['dialogs.contractor.contractor', contractorName],
      ['dialogs.contractor.contractorType', contractorType],
      ['dialogs.contractor.classification', classification],
    ],
  });
}
