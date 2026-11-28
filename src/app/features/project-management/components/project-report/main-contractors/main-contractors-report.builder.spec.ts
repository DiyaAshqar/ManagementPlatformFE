import { ClassificationProjectMainContractor, MainContractorReportDto } from '../../../../../../nswag/api-client';
import { buildMainContractorsReportHtml } from './main-contractors-report.builder';

describe('Main Contractors report layout', () => {
  it('shows the project and contractor details in one box while keeping payments under their stages', () => {
    const contractor = {
      constructorId: 21,
      constructorName: 'Selected Contractor',
      contractorTypeId: 26,
      contractorTypeName: 'Electrical Contractor',
      classification: ClassificationProjectMainContractor.SubContractor,
      amount: 950,
      totalPayments: 125,
    };
    const report = MainContractorReportDto.fromJS({
      project: {
        title: 'Project',
        projectNumber: '0032020',
        clientName: 'Project Owner',
        startDate: '2026-05-10T12:00:00',
        endDate: '2027-10-01T12:00:00',
      },
      stages: [
        { id: 36, milestoneName: 'Structure', milestoneOrder: 1, mainContractors: [
          { ...contractor, id: 8, payments: [{ receiptNo: 'Receipt A', paidAmount: 125 }] },
          { ...contractor, id: 9, contractorTypeName: undefined, amount: 700, totalPayments: undefined, payments: [{ receiptNo: 'Receipt B', paidAmount: 40 }] },
        ] },
        { id: 37, milestoneName: 'Finishing', milestoneOrder: 2, mainContractors: [
          { ...contractor, id: 10, totalPayments: 30, payments: [{ receiptNo: 'Receipt C', paidAmount: 30 }] },
          { ...contractor, id: 11, constructorId: 22, constructorName: 'Different Contractor', payments: [{ receiptNo: 'Receipt D', paidAmount: 125 }] },
        ] },
      ],
    });
    const html = buildMainContractorsReportHtml(report, { value: 21, label: 'Selected Contractor' }, 'en', {
      dialogs: { contractor: { classificationSub: 'Subcontractor' } },
    });
    const document = new DOMParser().parseFromString(html, 'text/html');
    const stages = [...document.querySelectorAll('.report-stage')];
    const structureContracts = stages[0].querySelectorAll('.stage-contract');

    expect(document.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toContain('assets/styles/report-document.css');
    const summaryCards = document.querySelectorAll('.ledger-block');
    expect(summaryCards.length).toBe(1);
    expect(summaryCards[0].parentElement?.classList.contains('report-overview-boxed')).toBeTrue();
    expect(summaryCards[0].previousElementSibling?.textContent).toBe('Project');
    expect([...summaryCards[0].querySelectorAll('dd')].map(field => field.textContent)).toEqual([
      '0032020', 'Project Owner', '10 May 2026', '1 Oct 2027',
      'Selected Contractor', 'Electrical Contractor', 'Subcontractor',
    ]);
    const stageText = stages.map(stage => stage.textContent).join(' ');
    expect(stageText).not.toContain('Selected Contractor');
    expect(stageText).not.toContain('Electrical Contractor');
    expect(stageText).not.toContain('Subcontractor');
    expect(stageText).not.toContain('Receipt D');
    expect(stages[0].querySelector('h2')?.textContent).toBe('Structure');
    expect(structureContracts.length).toBe(2);
    expect(structureContracts[0].querySelector('header')?.textContent).toContain('950.000');
    expect(structureContracts[0].querySelector('tbody')?.textContent).toContain('Receipt A');
    expect(structureContracts[1].querySelector('.report-facts')?.textContent).toContain('700.000');
    expect(structureContracts[1].querySelector('tbody')?.textContent).toContain('Receipt B');
    expect(stages[1].querySelector('.stage-contract tbody')?.textContent).toContain('Receipt C');
    expect(stages[0].querySelector('.report-total')?.textContent).toContain('165.000');
    expect(document.querySelector('.report-footer')?.textContent).toContain('195.000');
  });
});
