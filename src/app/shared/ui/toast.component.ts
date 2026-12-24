import { Component, DestroyRef, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { MessageService, ToastMessage } from './feedback.service';

interface VisibleToast {
  id: number;
  message: ToastMessage;
}

@Component({
  selector: 'p-toast',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-toast-region" [attr.data-position]="position()">
      @for (toast of items(); track toast.id) {
        <div class="ui-toast" [attr.data-severity]="toast.message.severity"
          [attr.role]="toast.message.severity === 'error' ? 'alert' : 'status'">
          <i class="pi" [class]="icon(toast.message.severity)" aria-hidden="true"></i>
          <div>
            @if (toast.message.summary) { <strong>{{ toast.message.summary }}</strong> }
            @if (toast.message.detail) { <div>{{ toast.message.detail }}</div> }
          </div>
          <button type="button" [attr.aria-label]="'common.close' | translate" (click)="dismiss(toast.id)">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        </div>
      }
    </div>
  `,
})
export class UiToast {
  readonly position = input('top-right');
  readonly life = input(5000);
  readonly key = input<string>();
  protected readonly items = signal<VisibleToast[]>([]);
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private nextId = 0;

  constructor() {
    const service = inject(MessageService);
    service.messages$.pipe(takeUntilDestroyed()).subscribe(messages => {
      for (const message of messages) {
        if (message.key !== this.key()) continue;
        const id = ++this.nextId;
        this.items.update(items => [...items, { id, message }]);
        if (!message.sticky) this.timers.set(id, setTimeout(() => this.dismiss(id), message.life ?? this.life()));
      }
    });
    service.clears$.pipe(takeUntilDestroyed()).subscribe(key => {
      if (key == null || key === this.key()) this.items().forEach(toast => this.dismiss(toast.id));
    });
    inject(DestroyRef).onDestroy(() => this.timers.forEach(timer => clearTimeout(timer)));
  }

  protected dismiss(id: number): void {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    this.items.update(items => items.filter(toast => toast.id !== id));
  }

  protected icon(severity?: string): string {
    if (severity === 'success') return 'pi-check';
    if (severity === 'error') return 'pi-times-circle';
    if (severity === 'warn') return 'pi-exclamation-triangle';
    return 'pi-info-circle';
  }
}

export const ToastModule = UiToast;
