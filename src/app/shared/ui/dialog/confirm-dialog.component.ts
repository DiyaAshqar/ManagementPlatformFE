import { NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, booleanAttribute, contentChildren, inject, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { UiButton } from '../button.component';
import { Confirmation, ConfirmationService } from '../feedback.service';
import { UiTemplate } from '../template.directive';
import { UiDialog } from './dialog.component';

@Component({
  selector: 'p-confirmDialog, p-confirmdialog',
  imports: [UiDialog, UiTemplate, UiButton, NgClass, NgTemplateOutlet, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <p-dialog [visible]="!!request()" [style]="style()" [breakpoints]="breakpoints()" [modal]="true"
      [closable]="closable()" [draggable]="draggable()" [resizable]="false"
      [header]="$safeNavigationMigration(request()?.header)" [showHeader]="!headless()"
      [contentStyle]="headless() ? { padding: '0' } : undefined" (visibleChange)="closed($event)">
      @if (request(); as confirmation) {
        @if (headless(); as custom) {
          <ng-container *ngTemplateOutlet="custom; context: { $implicit: confirmation }" />
        } @else {
          <div class="ui-confirm-body">
            @if (confirmation.icon) { <i [ngClass]="confirmation.icon" aria-hidden="true"></i> }
            <span>{{ confirmation.message }}</span>
          </div>
        }
      }
      @if (!headless()) {
        <ng-template pTemplate="footer">
          @if (request(); as confirmation) {
            @if (confirmation.rejectVisible !== false) {
              <p-button [label]="confirmation.rejectButtonProps?.label ?? confirmation.rejectLabel ?? ('common.no' | translate)"
                [severity]="confirmation.rejectButtonProps?.severity ?? 'secondary'"
                [outlined]="confirmation.rejectButtonProps?.outlined ?? true" [styleClass]="confirmation.rejectButtonStyleClass"
                [icon]="$safeNavigationMigration(confirmation.rejectButtonProps?.icon)" (onClick)="answer(false)" />
            }
            @if (confirmation.acceptVisible !== false) {
              <p-button [label]="confirmation.acceptButtonProps?.label ?? confirmation.acceptLabel ?? ('common.yes' | translate)"
                [severity]="$safeNavigationMigration(confirmation.acceptButtonProps?.severity)"
                [outlined]="confirmation.acceptButtonProps?.outlined ?? false" [styleClass]="confirmation.acceptButtonStyleClass"
                [icon]="$safeNavigationMigration(confirmation.acceptButtonProps?.icon)" (onClick)="answer(true)" />
            }
          }
        </ng-template>
      }
    </p-dialog>
  `,
})
export class UiConfirmDialog {
  readonly style = input<Record<string, string | number>>();
  readonly breakpoints = input<Record<string, string>>();
  readonly baseZIndex = input<number>();
  readonly closable = input(true, { transform: booleanAttribute });
  readonly draggable = input(true, { transform: booleanAttribute });
  private readonly templates = contentChildren(UiTemplate);
  private readonly service = inject(ConfirmationService);
  protected readonly request = signal<Confirmation | null>(null);

  constructor() {
    this.service.requests$.pipe(takeUntilDestroyed()).subscribe(request => this.request.set(request));
  }

  protected headless() { return this.templates().find(template => template.name() === 'headless')?.template ?? null; }
  protected closed(visible: boolean): void { if (!visible) this.answer(false); }
  protected answer(accepted: boolean): void {
    const request = this.request();
    this.request.set(null);
    if (accepted) request?.accept?.();
    else request?.reject?.();
  }
}

export const ConfirmDialogModule = [UiConfirmDialog, UiTemplate] as const;
export { UiTemplate } from '../template.directive';
