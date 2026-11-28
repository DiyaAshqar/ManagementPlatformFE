import { MainContractorReportDto } from '../../../../../../nswag/api-client';
import { buildMainContractorsReportHtml } from './main-contractors-report.builder';

describe('Main Contractors report layout', () => {
  it('keeps each contract’s details and payment table together under its stage', () => {
    const contractor = {
      constructorId: 21,
      constructorName: 'Selected Contractor',
      contractorTypeName: 'Electrical Contractor',
      amount: 950,
      totalPayments: 125,
    };
    const report = MainContractorReportDto.fromJS({
      project: { title: 'Project' },
      stages: [
        { id: 36, milestoneName: 'Structure', milestoneOrder: 1, mainContractors: [
          { ...contractor, id: 8, payments: [{ receiptNo: 'Receipt A', paidAmount: 125 }] },
          { ...contractor, id: 9, amount: 700, totalPayments: undefined, payments: [{ receiptNo: 'Receipt B', paidAmount: 40 }] },
        ] },
        { id: 37, milestoneName: 'Finishing', milestoneOrder: 2, mainContractors: [
          { ...contractor, id: 10, totalPayments: 30, payments: [{ receiptNo: 'Receipt C', paidAmount: 30 }] },
        ] },
      ],
    });
    const html = buildMainContractorsReportHtml(report, 'en', {});
    const document = new DOMParser().parseFromString(html, 'text/html');
    const stages = [...document.querySelectorAll('.report-stage')];
    const structureContracts = stages[0].querySelectorAll('.stage-contract');

    expect(document.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toContain('assets/styles/report-document.css');
    expect(document.querySelector('.report-overview')?.textContent).not.toContain(contractor.constructorName);
    expect(stages[0].querySelector('h2')?.textContent).toBe('Structure');
    expect(structureContracts.length).toBe(2);
    expect(structureContracts[0].querySelector('header')?.textContent).toContain('Electrical Contractor');
    expect(structureContracts[0].querySelector('tbody')?.textContent).toContain('Receipt A');
    expect(structureContracts[1].querySelector('.report-facts')?.textContent).toContain('700.000');
    expect(structureContracts[1].querySelector('tbody')?.textContent).toContain('Receipt B');
    expect(stages[1].querySelector('.stage-contract tbody')?.textContent).toContain('Receipt C');
    expect(stages[0].querySelector('.report-total')?.textContent).toContain('165.000');
    expect(document.querySelector('.report-footer')?.textContent).toContain('195.000');
  });
});
