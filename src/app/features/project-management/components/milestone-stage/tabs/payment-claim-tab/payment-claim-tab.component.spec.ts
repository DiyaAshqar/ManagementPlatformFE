import { provideHttpClient, withXhr } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';

import { ProjectStageClient } from '../../../../../../../nswag/api-client';
import { AuthService } from '../../../../../../core/auth/services/auth.service';
import { PaymentClaimTabComponent } from './payment-claim-tab.component';

describe('Payment claim cards', () => {
  for (const theme of ['light-theme', 'dark-theme']) {
    it(`uses the palette for all five type icons in ${theme}`, () => {
      TestBed.configureTestingModule({
        imports: [PaymentClaimTabComponent],
        providers: [provideTranslateService(), provideHttpClient(withXhr()), ProjectStageClient, { provide: AuthService, useValue: {} }],
      });
      const fixture = TestBed.createComponent(PaymentClaimTabComponent);
      const host: HTMLElement = fixture.nativeElement;
      host.classList.add(theme);
      fixture.detectChanges();

      const badges = [...host.querySelectorAll<HTMLElement>('.op-type-card-icon')];
      expect(badges.length).toBe(5);
      for (const badge of badges) {
        expect(getComputedStyle(badge).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
        expect(getComputedStyle(badge).borderTopLeftRadius).toBe('50%');
      }
      expect(getComputedStyle(badges[3]).backgroundColor).toBe('rgb(243, 232, 255)');
      expect(getComputedStyle(badges[3].querySelector('i')!).color).toBe('rgb(147, 51, 234)');
      expect(getComputedStyle(badges[4]).backgroundColor).toBe('rgb(254, 226, 226)');
      expect(getComputedStyle(badges[4].querySelector('i')!).color).toBe('rgb(220, 38, 38)');
    });
  }
});
