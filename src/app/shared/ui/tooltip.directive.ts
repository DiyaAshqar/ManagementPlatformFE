import { Overlay, OverlayRef, ConnectedPosition } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Component, DestroyRef, Directive, ElementRef, effect, inject, input, ChangeDetectionStrategy } from '@angular/core';

const positions: Record<string, ConnectedPosition> = {
  top: { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -7 },
  bottom: { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 7 },
  left: { originX: 'start', originY: 'center', overlayX: 'end', overlayY: 'center', offsetX: -7 },
  right: { originX: 'end', originY: 'center', overlayX: 'start', overlayY: 'center', offsetX: 7 },
};
let nextTooltipId = 0;

@Component({
  selector: 'ui-tooltip-content',
  template: '{{ text() }}',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-tooltip', role: 'tooltip' },
})
class TooltipContent {
  readonly text = input('');
}

@Directive({
  selector: '[pTooltip]',
  host: {
    '(pointerenter)': 'schedule()',
    '(pointerleave)': 'hide()',
    '(focusin)': 'schedule($event)',
    '(focusout)': 'hide()',
    '(keydown.escape)': 'hide()',
  },
})
export class UiTooltip {
  readonly text = input<string | null | undefined>(undefined, { alias: 'pTooltip' });
  readonly tooltipPosition = input('right');
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly overlays = inject(Overlay);
  private readonly id = `ui-tooltip-${++nextTooltipId}`;
  private ref: OverlayRef | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private descriptionTarget: HTMLElement | null = null;
  private updateText: ((text: string) => void) | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.hide());
    effect(() => {
      const text = this.text();
      if (!text) this.hide();
      else this.updateText?.(text);
    });
  }

  protected schedule(event?: FocusEvent): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.show(event?.target), event ? 0 : 180);
  }

  private show(target?: EventTarget | null): void {
    const text = this.text();
    if (!text || this.ref || !this.element.isConnected) return;
    const position = positions[this.tooltipPosition()] ?? positions['right'];
    const strategy = this.overlays.position().flexibleConnectedTo(this.element)
      .withPositions([position, positions['top'], positions['bottom']]).withPush(true).withViewportMargin(8);
    this.ref = this.overlays.create({ positionStrategy: strategy, scrollStrategy: this.overlays.scrollStrategies.reposition() });
    const content = this.ref.attach(new ComponentPortal(TooltipContent));
    const tooltip = content.location.nativeElement as HTMLElement;
    tooltip.id = this.id;
    this.updateText = value => content.setInput('text', value);
    this.updateText(text);
    this.descriptionTarget = target instanceof HTMLElement ? target
      : this.element.querySelector<HTMLElement>('button, input, a') ?? this.element;
    const previous = this.descriptionTarget.getAttribute('aria-describedby') ?? '';
    this.descriptionTarget.setAttribute('aria-describedby', `${previous} ${this.id}`.trim());
  }

  protected hide(): void {
    clearTimeout(this.timer);
    this.ref?.dispose();
    this.ref = null;
    this.updateText = undefined;
    if (this.descriptionTarget) {
      const previous = this.descriptionTarget.getAttribute('aria-describedby') ?? '';
      const ids = previous.split(/\s+/).filter(id => id && id !== this.id);
      if (ids.length) this.descriptionTarget.setAttribute('aria-describedby', ids.join(' '));
      else this.descriptionTarget.removeAttribute('aria-describedby');
    }
    this.descriptionTarget = null;
  }
}

export const TooltipModule = UiTooltip;
