import { ChangeDetectionStrategy, ChangeDetectorRef, Component, computed, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslateService } from '@ngx-translate/core';

import { STATUS_TONES, StatusEnumName, StatusTone } from '../../models/business-enums';
import { EnumLabelPipe } from '../../pipes/enum-label.pipe';

/** `<app-status-badge type="claimStatus" [value]="claim.status" />` */
@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [EnumLabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="status-badge" [attr.data-tone]="tone()">{{ value() | enumLabel: type() }}</span>`,
  styles: `
    .status-badge {
      --tone: var(--status-neutral);
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.2rem 0.6rem;
      border: 1px solid color-mix(in srgb, var(--tone) 35%, transparent);
      border-radius: 999px;
      background: color-mix(in srgb, var(--tone) 12%, transparent);
      color: color-mix(in srgb, var(--tone) 45%, var(--text-color));
      font-size: 0.8125rem;
      font-weight: 600;
      line-height: 1.4;
      white-space: nowrap;
    }

    .status-badge::before {
      content: '';
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      background: var(--tone);
    }

    [data-tone='info'] { --tone: var(--status-info); }
    [data-tone='warning'] { --tone: var(--status-warning); }
    [data-tone='success'] { --tone: var(--status-success); }
    [data-tone='danger'] { --tone: var(--status-danger); }

    [data-tone='muted'] {
      --tone: var(--status-muted);
      background: transparent;
      border-style: dashed;
      color: var(--text-color-secondary);
    }
  `,
})
export class StatusBadgeComponent {
  readonly type = input.required<StatusEnumName>();
  readonly value = input<string | null>();

  protected readonly tone = computed<StatusTone>(() => {
    const tones: Readonly<Record<string, StatusTone>> = STATUS_TONES[this.type()];
    return tones[this.value() ?? ''] ?? 'neutral';
  });

  constructor() {
    const changes = inject(ChangeDetectorRef);
    inject(TranslateService).onLangChange.pipe(takeUntilDestroyed()).subscribe(() => changes.markForCheck());
  }
}
