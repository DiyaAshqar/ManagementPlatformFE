import {
  ClassificationProjectMainContractor,
  MainContractorReportDto,
  MainContractorReportPaymentDto,
} from '../../../../../../nswag/api-client';
import { safeSum } from '../../../../reporting/utilities/report-calculation.utils';
import { ProjectReportLanguage } from '../models/project-report.model';
import { createProjectStageReportDocument, projectStageLabel } from '../utilities/project-stage-report-document.util';

const paymentColumns = ['paymentDate', 'paidAmount', 'notes', 'receiptNo', 'paymentMethod', 'chequeNo', 'transferRef']
  .map(key => `dialogs.contractorPayment.${key}`);

export function buildMainContractorsReportHtml(
  report: MainContractorReportDto,
  language: ProjectReportLanguage,
  translations: Record<string, unknown>,
): string {
  const { translate, text, money, date, fields, table, empty, render } = createProjectStageReportDocument(language, translations);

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

  const sections = (report.stages ?? []).map(stage => {
    const contractorTotals: number[] = [];
    const contractors = (stage.mainContractors ?? []).map(contractor => {
      const payments = contractor.payments ?? [];
      const paid = contractor.totalPayments ?? safeSum(payments.map(payment => payment.paidAmount ?? 0), 3);
      contractorTotals.push(paid);
      const classification = contractor.classificationName || translate(
        contractor.classification === ClassificationProjectMainContractor.MainContractor ? 'dialogs.contractor.classificationMain'
          : contractor.classification === ClassificationProjectMainContractor.SubContractor ? 'dialogs.contractor.classificationSub'
            : 'dialogs.contractor.classificationUnclassified',
      );
      const details = fields([
        ['dialogs.contractor.contractorType', contractor.contractorTypeName || contractor.contractorTypeId],
        ['dialogs.contractor.classification', classification],
        ['dialogs.contractor.contractAmount', money(contractor.amount)],
        ['projectTabs.contractorPayment.totalPaid', money(paid)],
        ['dialogs.contractor.startDate', date(contractor.startDate)],
        ['dialogs.contractor.endDate', date(contractor.endDate)],
      ]);
      const rows = payments.map(payment => [
        date(payment.paymentDate), money(payment.paidAmount), payment.notes, payment.receiptNo,
        paymentMethodLabel(payment), payment.chequeNo, payment.transferReferenceNumber,
      ]);
      return `<article class="stage-contract"><header><h3><bdi>${text(contractor.constructorName)}</bdi></h3>${details}</header>${table(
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

  return render('mainContractorReport.title', report.project, sections, 'mainContractorReport.stageTotal', 'projectTabs.contractorPayment.totalPaid');
}
