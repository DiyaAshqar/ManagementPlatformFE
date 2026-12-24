import { NgClass, NgStyle, NgTemplateOutlet } from '@angular/common';
import { CdkConnectedOverlay, ConnectedPosition } from '@angular/cdk/overlay';
import { Component, ElementRef, Injector, afterNextRender, booleanAttribute, inject, input, signal, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MenuItem } from './feedback.service';
import { UiOverlayMotion } from './overlay-motion';

const menuPositions: ConnectedPosition[] = [
  { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 2 },
  { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -2 },
  { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 2 },
];
const popoverPositions = menuPositions.map(position => ({ ...position, offsetY: position.originY === 'top' ? -5 : 5 }));

@Component({
  selector: 'p-menu',
  imports: [CdkConnectedOverlay, NgClass, NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (popup()) {
      @if (anchor(); as target) {
        <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="target"
          [cdkConnectedOverlayOpen]="overlayMotion.isAttached()" [cdkConnectedOverlayPositions]="positions"
          cdkConnectedOverlayTransformOriginOn=".ui-floating-panel"
          [cdkConnectedOverlayPush]="true" [cdkConnectedOverlayViewportMargin]="8"
          [cdkConnectedOverlayDisableClose]="true" (overlayOutsideClick)="outside($event)"
          (attach)="onAttach()" (detach)="overlayMotion.detached()">
          <ng-container *ngTemplateOutlet="content" />
        </ng-template>
      }
    } @else {
      <ng-container *ngTemplateOutlet="content" />
    }
    <ng-template #content>
      <div #panel class="ui-menu p-menu ui-floating-panel" [ngClass]="styleClass()" role="menu"
        [attr.inert]="popup() && !open() ? '' : null" [attr.tabindex]="popup() ? -1 : null" (keydown)="handleKey($event)">
        @for (item of model(); track $index) {
          @if (item.visible !== false) {
            @if (item.separator) { <div class="ui-menu-separator" role="separator"></div> }
            @else if (item.routerLink) {
              <a role="menuitem" [routerLink]="item.disabled ? null : item.routerLink" [attr.aria-disabled]="item.disabled || null"
                [attr.tabindex]="popup() ? -1 : null" (click)="activate(item, $event)">
                <ng-container *ngTemplateOutlet="label; context: { $implicit: item }" />
              </a>
            } @else {
              <button type="button" role="menuitem" [disabled]="item.disabled" [attr.tabindex]="popup() ? -1 : null"
                (click)="activate(item, $event)">
                <ng-container *ngTemplateOutlet="label; context: { $implicit: item }" />
              </button>
            }
          }
        }
      </div>
    </ng-template>
    <ng-template #label let-item>
      @if (item.icon) { <i class="ui-menu-icon" [ngClass]="item.icon" aria-hidden="true"></i> }
      <span>{{ item.label }}</span>
    </ng-template>
  `,
})
export class UiMenu {
  readonly model = input<readonly MenuItem[]>([]);
  readonly popup = input(false, { transform: booleanAttribute });
  readonly styleClass = input<string>();
  protected readonly positions = menuPositions;
  protected readonly anchor = signal<HTMLElement | null>(null);
  protected readonly overlayMotion = new UiOverlayMotion();
  readonly open = this.overlayMotion.isOpen;
  private readonly injector = inject(Injector);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  toggle(event: Event): void { this.open() ? this.hide() : this.show(event); }
  show(event: Event): void {
    const anchor = event.currentTarget ?? event.target;
    if (!(anchor instanceof HTMLElement)) return;
    this.anchor.set(anchor);
    const panel = this.panel()?.nativeElement;
    this.overlayMotion.show(panel);
    if (panel?.isConnected && this.popup()) afterNextRender(() => this.focusPanel(), { injector: this.injector });
  }
  hide(): void { this.overlayMotion.hide(this.panel()?.nativeElement); }
  protected outside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.anchor()?.contains(event.target)) this.hide();
  }
  protected onAttach(): void {
    queueMicrotask(() => {
      if (!this.open()) return;
      this.overlayMotion.enter(this.panel()?.nativeElement);
      this.focusPanel();
    });
  }
  private focusPanel(): void {
    if (this.open()) this.panel()?.nativeElement.focus({ preventScroll: true });
  }
  protected activate(item: MenuItem, event: Event): void {
    if (item.disabled) { event.preventDefault(); return; }
    this.hide();
    item.command?.({ originalEvent: event, item });
    this.restoreFocus();
  }
  protected handleKey(event: KeyboardEvent): void {
    const items = this.focusable();
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.hide();
      this.restoreFocus();
    } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) && items.length) {
      event.preventDefault();
      const current = items.indexOf(event.target as HTMLElement);
      const last = items.length - 1;
      let index: number;
      switch (event.key) {
        case 'Home': index = 0; break;
        case 'End': index = last; break;
        case 'ArrowDown': index = current === last ? 0 : current + 1; break;
        default: index = current <= 0 ? last : current - 1;
      }
      items[index]?.focus();
    } else if (event.key === 'Tab' && this.popup()) {
      this.hide();
      this.restoreFocus();
    }
  }
  private focusable(): HTMLElement[] {
    return Array.from(this.panel()?.nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled):not([aria-disabled="true"])') ?? []);
  }
  private restoreFocus(): void {
    const anchor = this.anchor();
    if (anchor) (anchor.matches('button,a') ? anchor : anchor.querySelector<HTMLElement>('button,a'))?.focus();
  }
}

@Component({
  selector: 'p-popover',
  imports: [CdkConnectedOverlay, NgStyle],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (anchor(); as target) {
      <ng-template cdkConnectedOverlay [cdkConnectedOverlayOrigin]="target"
        [cdkConnectedOverlayOpen]="overlayMotion.isAttached()" [cdkConnectedOverlayPositions]="positions"
        cdkConnectedOverlayTransformOriginOn=".ui-floating-panel" (attach)="animatePanel()" (detach)="overlayMotion.detached()"
        [cdkConnectedOverlayPush]="true" [cdkConnectedOverlayViewportMargin]="8"
        [cdkConnectedOverlayDisableClose]="true" (overlayKeydown)="handleKey($event)" (overlayOutsideClick)="outside($event)">
        <div #panel class="ui-popover p-popover ui-floating-panel" [ngStyle]="style()"
          [attr.inert]="open() ? null : ''"><ng-content /></div>
      </ng-template>
    }
  `,
})
export class UiPopover {
  readonly style = input<Record<string, string | number>>();
  protected readonly positions = popoverPositions;
  protected readonly anchor = signal<HTMLElement | null>(null);
  protected readonly overlayMotion = new UiOverlayMotion();
  protected readonly open = this.overlayMotion.isOpen;
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  toggle(event: Event): void { this.open() ? this.hide() : this.show(event); }
  show(event: Event): void {
    const anchor = event.currentTarget ?? event.target;
    if (!(anchor instanceof HTMLElement)) return;
    this.anchor.set(anchor);
    this.overlayMotion.show(this.panel()?.nativeElement);
  }
  hide(): void { this.overlayMotion.hide(this.panel()?.nativeElement); }
  protected animatePanel(): void {
    queueMicrotask(() => this.overlayMotion.enter(this.panel()?.nativeElement));
  }
  protected handleKey(event: KeyboardEvent): void {
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      this.hide();
    }
  }
  protected outside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.anchor()?.contains(event.target)) this.hide();
  }
}

export const MenuModule = UiMenu;
export const PopoverModule = UiPopover;
