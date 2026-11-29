import { DestroyRef, inject, signal } from '@angular/core';

const hiddenFrame: Keyframe = { opacity: 0, transform: 'scale(0.97)' };
const shownFrame: Keyframe = { opacity: 1, transform: 'none' };

export class UiOverlayMotion {
  readonly isOpen = signal(false);
  readonly isAttached = signal(false);
  private animation?: Animation;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.animation?.cancel());
  }

  show(panel?: HTMLElement): void {
    this.isOpen.set(true);
    this.isAttached.set(true);
    if (panel?.isConnected) this.enter(panel);
  }

  enter(panel?: HTMLElement): void {
    if (this.isOpen()) this.play(panel, true);
  }

  hide(panel?: HTMLElement): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    if (!this.play(panel, false)) this.isAttached.set(false);
  }

  detached(): void {
    this.animation?.cancel();
    this.animation = undefined;
    this.isOpen.set(false);
    this.isAttached.set(false);
  }

  private play(panel: HTMLElement | undefined, entering: boolean): boolean {
    const view = panel?.ownerDocument.defaultView;
    const canAnimate = panel?.isConnected && typeof panel.animate === 'function' && view &&
      !view.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!canAnimate) {
      this.animation?.cancel();
      this.animation = undefined;
      return false;
    }

    const style = this.animation ? view.getComputedStyle(panel) : null;
    const from = style
      ? { opacity: style.opacity, transform: style.transform }
      : entering ? hiddenFrame : shownFrame;
    this.animation?.cancel();
    const animation = panel.animate([from, entering ? shownFrame : hiddenFrame], {
      duration: entering ? 160 : 110,
      easing: entering ? 'cubic-bezier(0.2, 0, 0, 1)' : 'ease-in',
      fill: 'both',
    });
    this.animation = animation;
    void animation.finished.then(() => {
      if (this.animation !== animation) return;
      if (entering) {
        this.animation = undefined;
        animation.cancel();
      } else {
        this.isAttached.set(false);
      }
    }, () => { /* Reopening or destroying the overlay cancels the prior animation. */ });
    return true;
  }
}
