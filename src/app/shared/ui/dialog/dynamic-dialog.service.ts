import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { NgComponentOutlet } from '@angular/common';
import { Component, Injectable, Injector, Type, inject, ChangeDetectionStrategy } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

export class DynamicDialogConfig {
  header?: string;
  width?: string;
  height?: string;
  modal?: boolean;
  closable?: boolean;
  data?: any;
}

export class DynamicDialogRef {
  readonly onClose;

  constructor(private readonly ref: Pick<DialogRef<any>, 'closed' | 'close'>) {
    this.onClose = ref.closed;
  }

  close(value?: unknown): void { this.ref.close(value); }
  destroy(): void { this.ref.close(); }
}

interface DialogContent {
  type: Type<unknown>;
  config: DynamicDialogConfig;
}

@Component({
  selector: 'ui-dynamic-dialog-content',
  imports: [NgComponentOutlet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="ui-dialog-frame" [style.width]="dialog.config.width" [style.height]="dialog.config.height">
      <header class="ui-dialog-heading">
        <div class="ui-dialog-title">{{ dialog.config.header }}</div>
        @if (dialog.config.closable !== false) {
          <button class="ui-dialog-icon" type="button" [attr.aria-label]="'common.close' | translate" (click)="ref.close()">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        }
      </header>
      <div class="ui-dialog-content">
        <ng-container *ngComponentOutlet="dialog.type; injector: contentInjector" />
      </div>
    </section>
  `,
})
class DynamicDialogContent {
  protected readonly dialog = inject<DialogContent>(DIALOG_DATA);
  protected readonly ref = inject(DialogRef);
  protected readonly contentInjector = Injector.create({
    parent: inject(Injector),
    providers: [
      { provide: DynamicDialogRef, useValue: new DynamicDialogRef(this.ref) },
      { provide: DynamicDialogConfig, useValue: this.dialog.config },
    ],
  });
}

@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly dialogs = inject(Dialog);

  open(type: Type<unknown>, config: DynamicDialogConfig = {}): DynamicDialogRef {
    const ref = this.dialogs.open(DynamicDialogContent, {
      data: { type, config },
      ariaLabel: config.header,
      hasBackdrop: config.modal ?? true,
      disableClose: true,
      backdropClass: 'ui-dialog-backdrop',
      autoFocus: 'dialog',
      maxWidth: '100vw',
    });
    ref.keydownEvents.subscribe(event => {
      if (event.key === 'Escape' && !event.defaultPrevented && config.closable !== false) {
        event.preventDefault();
        ref.close();
      }
    });
    return new DynamicDialogRef(ref);
  }
}
