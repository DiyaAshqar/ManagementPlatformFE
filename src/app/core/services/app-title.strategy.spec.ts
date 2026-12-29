import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, TitleStrategy, provideRouter } from '@angular/router';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';

import { AppTitleStrategy } from './app-title.strategy';

@Component({ template: '' })
class PageComponent {}

describe('AppTitleStrategy', () => {
  it('shows the page name in the current language, or the app name alone', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        provideRouter([
          { path: 'quotes', title: 'quotes', component: PageComponent },
          { path: 'other', component: PageComponent },
        ]),
        { provide: TitleStrategy, useExisting: AppTitleStrategy },
      ],
    });
    const router = TestBed.inject(Router);
    const translate = TestBed.inject(TranslateService);
    const title = TestBed.inject(Title);

    await router.navigateByUrl('/quotes');
    // The texts are not here yet: no raw key in the tab.
    expect(title.getTitle()).toBe('ICONIC');
    translate.setTranslation('en', { quotes: 'Quotations' });
    translate.setTranslation('ar', { quotes: 'عروض الأسعار' });
    translate.use('en');
    expect(title.getTitle()).toBe('ICONIC – Quotations');
    translate.use('ar');
    expect(title.getTitle()).toBe('ICONIC – عروض الأسعار');

    await router.navigateByUrl('/other');
    expect(title.getTitle()).toBe('ICONIC');
  });
});
