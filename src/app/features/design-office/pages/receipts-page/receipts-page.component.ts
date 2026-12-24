import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';

import { ReceiptsListComponent } from '../../components/receipts-list/receipts-list.component';

/** All client receipts (ICON-52). `?client=` opens one client's receipts. */
@Component({
  selector: 'app-office-receipts-page',
  standalone: true,
  imports: [TranslatePipe, ReceiptsListComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="of-page">
      <div class="of-header">
        <div class="of-header-left">
          <div class="of-header-icon"><i class="pi pi-wallet" aria-hidden="true"></i></div>
          <div>
            <h1 class="of-title">{{ 'office.receipts.title' | translate }}</h1>
            <p class="of-subtitle">{{ 'office.receipts.subtitle' | translate }}</p>
          </div>
        </div>
      </div>
      <app-receipts-list [clientId]="clientId()" />
    </div>
  `,
})
export class OfficeReceiptsPageComponent {
  protected readonly clientId = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => Number(params.get('client')) || null)),
    { initialValue: null },
  );
}
