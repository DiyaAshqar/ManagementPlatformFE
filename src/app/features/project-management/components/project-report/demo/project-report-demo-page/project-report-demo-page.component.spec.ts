import { HttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';

import { ProjectClient, ReportClient } from '../../../../../../../nswag/api-client';
import { AuthService } from '../../../../../../core/auth/services/auth.service';
import { LanguageService } from '../../../../../../core/services/language.service';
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
      imports: [ProjectReportDemoPageComponent, TranslateModule.forRoot()],
      providers: [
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
