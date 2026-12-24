import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';

/** Inline "could not load" message with a Retry action, for dropdowns and sections. */
@Component({
  selector: 'app-load-error',
  standalone: true,
  imports: [ButtonModule, TranslatePipe],
  template: `
    <div class="load-error" role="alert">
      <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
      <span>{{ message() || ('business.loadError' | translate) }}</span>
      <p-button [label]="'business.retry' | translate" icon="pi pi-refresh" size="small" [text]="true"
        [loading]="retrying()" (onClick)="retry.emit()" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: `
    .load-error {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      color: var(--control-button-danger-text);
      font-size: 0.875rem;
    }
  `,
})
export class LoadErrorComponent {
  readonly message = input<string>();
  readonly retrying = input(false);
  readonly retry = output<void>();
}
