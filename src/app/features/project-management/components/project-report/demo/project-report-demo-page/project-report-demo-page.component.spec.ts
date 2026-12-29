import { HttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ProjectClient, ReportClient } from '../../../../../../../nswag/api-client';
import { AuthService } from '../../../../../../core/auth/services/auth.service';
import { LanguageService } from '../../../../../../core/services/language.service';
import { PrintService } from '../../../../../../shared/services/print.service';
import { ProjectReportDemoPageComponent } from './project-report-demo-page.component';

describe('Project Report language', () => {
  const en = {
    projectReport: { cover: { title: 'Project Report' }, page: { cards: { boq: { title: 'Bill of Quantities' } } } },
    projectDetail: { printDialog: { languageEnglish: 'English', languageArabic: 'Arabic' } },
  };
  const ar = {
    projectReport: { cover: { title: 'تقرير المشروع' }, page: { cards: { boq: { title: 'كشف الكميات' } } } },
    projectDetail: { printDialog: { languageEnglish: 'الإنجليزية', languageArabic: 'العربية' } },
  };

  let fixture: ComponentFixture<ProjectReportDemoPageComponent>;
  const language = { currentLanguage: signal('en'), isRTL: signal(false) };

  async function useInterfaceLanguage(locale: 'en' | 'ar'): Promise<void> {
    TestBed.inject(TranslateService).use(locale);
    language.currentLanguage.set(locale);
    language.isRTL.set(locale === 'ar');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ProjectReportDemoPageComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        { provide: LanguageService, useValue: language },
        { provide: AuthService, useValue: { hasPermission: () => false, hasAnyPermission: () => false, permissions: signal([]) } },
        { provide: HttpClient, useValue: { get: (url: string) => of(url.endsWith('ar.json') ? ar : en) } },
        { provide: ProjectClient, useValue: { getAllProjects: () => of({ data: { data: [{ id: 5, title: 'Project' }] } }) } },
        { provide: ReportClient, useValue: {} },
      ],
    });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', en);
    translate.setTranslation('ar', ar);
    fixture = TestBed.createComponent(ProjectReportDemoPageComponent);
  });

  it('translates the heading and cards and follows the interface direction and default language', async () => {
    await useInterfaceLanguage('en');
    const page: HTMLElement = fixture.nativeElement.querySelector('.report-page');
    expect(page.dir).toBe('ltr');
    expect(page.textContent).toContain('Project Report');
    expect(page.textContent).toContain('Bill of Quantities');
    expect(page.textContent).not.toContain('كشف الكميات');
    expect(fixture.componentInstance.selectedLanguage()).toBe('en');

    await useInterfaceLanguage('ar');
    expect(page.dir).toBe('rtl');
    expect(page.textContent).toContain('تقرير المشروع');
    expect(page.textContent).toContain('كشف الكميات');
    expect(fixture.componentInstance.selectedLanguage()).toBe('ar');
  });

  it('keeps an explicit report language when the interface language changes', async () => {
    await useInterfaceLanguage('en');
    fixture.debugElement.queryAll(By.css('p-select'))[1].triggerEventHandler('ngModelChange', 'en');

    await useInterfaceLanguage('ar');
    expect(fixture.nativeElement.querySelector('.report-page').dir).toBe('rtl');
    expect(fixture.componentInstance.selectedLanguage()).toBe('en');
    expect(fixture.componentInstance.documentTranslationReady()).toBeTrue();
  });
});

describe('Project Report sections and engineering fees', () => {
  let component: ProjectReportDemoPageComponent;
  let fixture: ComponentFixture<ProjectReportDemoPageComponent>;
  let canViewFinance: boolean;
  let printed: Document;

  // Paid (500) differs from the contract value (1000) so the fee base is unambiguous.
  const stage = {
    id: 7, milestone: { name: 'Foundations' },
    boqs: [{ subTotal: 750 }],
    mainContractors: [{ amount: 1000, totalPayments: 500 }],
    variationOrders: [{ subTotal: 200 }], surveyingVisits: [{ subTotal: 100 }], expenses: [{ totalAmount: 300 }],
  };
  const summary = { id: 7, milestone: { name: 'Foundations' }, boqsTotal: 750, mCsTotal: 500, vOsTotal: 200, sVsTotal: 100, expensesTotal: 300, budgetPercentage: 40 };
  let agreementPayment: { monthlyPayment: { percentageFees: number } };

  async function load(stageIds: number[]): Promise<void> {
    component.selectedProjectId = 5;
    component.selectedStageIds = stageIds;
    component.loadReport();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const headings = (root: ParentNode, selector: string) => Array.from(root.querySelectorAll(selector)).map((item) => item.textContent!.trim());
  const printDetailed = () => { component.print(); return printed; };
  const printSummary = () => { component.printSummary(); return printed; };

  beforeEach(() => {
    canViewFinance = true;
    agreementPayment = { monthlyPayment: { percentageFees: 10 } };
    TestBed.configureTestingModule({
      imports: [ProjectReportDemoPageComponent],
      providers: [
        provideTranslateService(),
        provideNoopAnimations(),
        { provide: LanguageService, useValue: { currentLanguage: signal('en'), isRTL: signal(false) } },
        { provide: AuthService, useValue: { hasPermission: () => canViewFinance, hasAnyPermission: () => canViewFinance, permissions: signal([]) } },
        { provide: HttpClient, useValue: { get: () => of({}) } },
        { provide: PrintService, useValue: { openAndPrint: (html: string) => { printed = new DOMParser().parseFromString(html, 'text/html'); } } },
        { provide: ProjectClient, useValue: { getAllProjects: () => of({ data: { data: [{ id: 5, title: 'Project' }] } }) } },
        {
          provide: ReportClient, useValue: {
            getProjectStageDetails: () => of({ succeeded: true, data: { agreementPayment, project: { stage } } }),
            getProjectStagesSummary: () => of({ succeeded: true, data: { agreementPayment, project: { projectStagesSummary: [summary, { ...summary, id: 8 }] } } }),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(ProjectReportDemoPageComponent);
    component = fixture.componentInstance;
  });

  it('hides a deselected section from the summary on screen and in print and takes it off the totals', async () => {
    await load([7, 8]);
    const screen: HTMLElement = fixture.nativeElement;
    expect(headings(screen, '.milestone-summary-card dt')).toContain('BOQ');
    expect(headings(screen, '.claim-table th')).toContain('BOQ');
    expect(headings(printSummary(), '.report-summary-card dt, .report-summary-table th')).toContain('BOQ');
    const before = component.grandTotal!.total;

    component.toggleCard('boq');
    component.toggleCard('pmc');
    fixture.detectChanges();

    for (const labels of [headings(screen, '.milestone-summary-card dt, .claim-table th'), headings(printSummary(), '.report-summary-card dt, .report-summary-table th')]) {
      expect(labels).not.toContain('BOQ');
      expect(labels).not.toContain('MC');
      expect(labels).not.toContain('projectReport.page.budgetRatio');
      expect(labels).not.toContain('projectReport.page.budgetStageRatio');
      expect(labels).toContain('projectReport.page.cards.vo.title');
      expect(labels).toContain('projectReport.page.grandTotal');
    }
    // Two stages with 500 paid to main contractors each; the BOQ is not part of the total.
    expect(component.grandTotal!.total).toBe(before - 1000);
  });

  it('takes a deselected section off the fees and the total of the detailed print', async () => {
    await load([7]);
    component.toggleCard('pmc');
    fixture.detectChanges();
    const blocks = printDetailed().querySelectorAll('.sdt-block');
    expect(headings(blocks[blocks.length - 2], 'td')).toEqual(['600.00', '10%', '60.00']);
    expect(headings(blocks[blocks.length - 1], '.sdt-total-value')).toEqual(['600.00']);
  });

  it('places the engineering fees directly before SUM, using the same base as SUM and the summary', async () => {
    await load([7]);
    const doc = printDetailed();
    expect(headings(doc, '.sdt-head > .sdt-badge').slice(-2)).toEqual(['FEE', 'SUM']);
    const blocks = doc.querySelectorAll('.sdt-block');
    expect(headings(blocks[blocks.length - 2], 'td')).toEqual(['1,100.00', '10%', '110.00']);
    expect(headings(blocks[blocks.length - 1], '.sdt-total-value')).toEqual(['1,100.00']);
    expect(component.engineeringFees).toBe(110);
  });

  it('omits the engineering fees when the agreement has no percentage rate', async () => {
    agreementPayment = { monthlyPayment: { percentageFees: 0 } };
    await load([7]);
    expect(headings(printDetailed(), '.sdt-head > .sdt-badge').slice(-1)).toEqual(['SUM']);
    expect(headings(printDetailed(), '.sdt-head > .sdt-badge')).not.toContain('FEE');
  });

  it('omits the engineering fees when the option is off or the permission is missing', async () => {
    await load([7]);
    component.includePercentageFees = false;
    component.refresh();
    expect(headings(printDetailed(), '.sdt-head > .sdt-badge')).not.toContain('FEE');

    component.includePercentageFees = true;
    canViewFinance = false;
    component.refresh();
    expect(headings(printDetailed(), '.sdt-head > .sdt-badge')).not.toContain('FEE');
  });
});
