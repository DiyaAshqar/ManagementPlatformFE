import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';

import { StatusBadgeComponent } from './status-badge.component';

describe('StatusBadgeComponent', () => {
  let fixture: ComponentFixture<StatusBadgeComponent>;
  const badge = () => fixture.nativeElement.querySelector('.status-badge') as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [StatusBadgeComponent], providers: [provideTranslateService()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { business: { enums: { claimStatus: { overdue: 'Overdue' } } } });
    translate.setTranslation('ar', { business: { enums: { claimStatus: { overdue: 'متأخرة' } } } });
    translate.use('en');
    fixture = TestBed.createComponent(StatusBadgeComponent);
    fixture.componentRef.setInput('type', 'claimStatus');
  });

  it('shows the colour and label, and follows the language', () => {
    fixture.componentRef.setInput('value', 'overdue');
    fixture.detectChanges();
    expect(badge().dataset['tone']).toBe('danger');
    expect(badge().textContent).toBe('Overdue');

    TestBed.inject(TranslateService).use('ar');
    fixture.detectChanges();
    expect(badge().textContent).toBe('متأخرة');
  });

  it('shows a status it does not know as plain text', () => {
    fixture.componentRef.setInput('value', 'brandNew');
    fixture.detectChanges();
    expect(badge().dataset['tone']).toBe('neutral');
    expect(badge().textContent).toBe('brandNew');
  });
});
