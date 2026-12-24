import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogModule } from 'primeng/dialog';
import { MessageService } from 'primeng/api';
import { ToastModule } from 'primeng/toast';

import { appConfig } from './app.config';

// Declared in main.ts, which the test build does not include.
declare global {
  interface Window {
    __env?: { API_URL?: string; DEPLOYED_AT?: string };
  }
}

@Component({
  imports: [DialogModule, ToastModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p-toast position="top-right" />
    <p-dialog [visible]="true" [modal]="true" header="Dialog">Body</p-dialog>
  `,
})
class DialogWithToastComponent {}

describe('appConfig', () => {
  it('keeps toasts above an open modal dialog', async () => {
    TestBed.configureTestingModule({ providers: [...appConfig.providers] });
    const fixture = TestBed.createComponent(DialogWithToastComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    TestBed.inject(MessageService).add({ severity: 'error', summary: 'Failed', sticky: true });
    fixture.detectChanges();

    expect(document.querySelector('.cdk-overlay-container .ui-dialog-frame')).not.toBeNull();
    const toast = (fixture.nativeElement as HTMLElement).querySelector('.ui-toast')!;
    const box = toast.getBoundingClientRect();
    const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    expect(toast.contains(onTop)).toBeTrue();

    fixture.destroy();
  });
});
