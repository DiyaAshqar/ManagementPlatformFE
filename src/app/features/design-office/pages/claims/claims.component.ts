import { Component, ChangeDetectionStrategy } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

import { ClaimsListComponent } from '../../components/claims-list/claims-list.component';

/** All payment claims (ICON-51). */
@Component({
  selector: 'app-office-claims',
  standalone: true,
  imports: [TranslatePipe, ClaimsListComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="of-page">
      <div class="of-header">
        <div class="of-header-left">
          <div class="of-header-icon"><i class="pi pi-wallet" aria-hidden="true"></i></div>
          <div>
            <h1 class="of-title">{{ 'office.claims.title' | translate }}</h1>
            <p class="of-subtitle">{{ 'office.claims.subtitle' | translate }}</p>
          </div>
        </div>
      </div>
      <app-claims-list />
    </div>
  `,
})
export class OfficeClaimsComponent {}
