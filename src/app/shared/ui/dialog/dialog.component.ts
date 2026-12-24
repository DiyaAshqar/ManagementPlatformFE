import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { CdkDrag, CdkDragHandle } from '@angular/cdk/drag-drop';
import { Overlay } from '@angular/cdk/overlay';
import { CdkScrollable, ViewportRuler } from '@angular/cdk/scrolling';
import { NgStyle, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, TemplateRef, booleanAttribute, computed, contentChildren, effect, inject, input, output, signal, untracked, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { UiTemplate } from '../template.directive';

let nextDialogId = 0;

@Component({
  selector: 'p-dialog, p-drawer',
  imports: [NgStyle, NgTemplateOutlet, CdkDrag, CdkDragHandle, CdkScrollable, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './dialog.component.html',
})
export class UiDialog {
  private readonly dialogs = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly viewport = inject(ViewportRuler);
  private readonly viewportWidth = toSignal(this.viewport.change().pipe(map(() => this.viewport.getViewportSize().width)),
    { initialValue: this.viewport.getViewportSize().width });
  private readonly templates = contentChildren(UiTemplate);
  private readonly portal = viewChild<TemplateRef<unknown>>('portal');
  private ref: DialogRef | null = null;
  private destroyed = false;

  readonly visible = input(false, { transform: booleanAttribute });
  readonly modal = input(false, { transform: booleanAttribute });
  readonly dismissableMask = input(false, { transform: booleanAttribute });
  readonly closeOnEscape = input(true, { transform: booleanAttribute });
  readonly closable = input(true, { transform: booleanAttribute });
  readonly showCloseIcon = input(true, { transform: booleanAttribute });
  readonly showHeader = input(true, { transform: booleanAttribute });
  readonly draggable = input(true, { transform: booleanAttribute });
  readonly resizable = input(true, { transform: booleanAttribute });
  readonly maximizable = input(false, { transform: booleanAttribute });
  readonly header = input<string>();
  readonly position = input('left');
  readonly style = input<Record<string, string | number>>();
  readonly contentStyle = input<Record<string, string | number>>();
  readonly breakpoints = input<Record<string, string>>();
  readonly styleClass = input<string>();
  readonly visibleChange = output<boolean>();
  readonly onShow = output<void>();
  readonly onHide = output<void>();
  protected readonly drawer = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.localName === 'p-drawer';
  protected readonly titleId = `ui-dialog-title-${++nextDialogId}`;
  protected readonly maximized = signal(false);
  protected readonly frameStyle = computed(() => {
    const breakpoints = Object.entries(this.breakpoints() ?? {}).sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
    const width = breakpoints.find(([maximum]) => this.viewportWidth() <= parseFloat(maximum))?.[1];
    return { ...this.style(), ...(width ? { width } : {}) };
  });

  constructor() {
    effect(() => {
      const portal = this.portal();
      const visible = this.visible();
      untracked(() => {
        if (visible && portal && !this.ref) this.open(portal);
        else if (!visible) this.ref?.close();
      });
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.ref?.close();
    });
  }

  protected template(name: string) {
    return this.templates().find(template => template.name() === name)?.template ?? null;
  }

  protected close(): void { this.ref?.close(); }
  protected toggleMaximized(): void { this.maximized.update(maximized => !maximized); }

  private open(portal: TemplateRef<unknown>): void {
    const drawer = this.drawer;
    const modal = this.modal() || drawer;
    const position = this.overlay.position().global();
    if (drawer) this.position() === 'right' ? position.right() : position.left();
    else position.centerHorizontally();
    if (drawer) position.top();
    else position.centerVertically();
    this.maximized.set(false);
    const ref = this.dialogs.open(portal, {
      hasBackdrop: modal,
      ariaLabelledBy: this.showHeader() && (this.header() || this.template('header')) ? this.titleId : null,
      positionStrategy: position,
      scrollStrategy: modal ? this.overlay.scrollStrategies.block() : this.overlay.scrollStrategies.noop(),
      disableClose: true,
      backdropClass: 'ui-dialog-backdrop',
      autoFocus: 'dialog',
      maxWidth: '100vw',
    });
    this.ref = ref;
    ref.backdropClick.subscribe(() => {
      if (this.dismissableMask() || drawer) ref.close();
    });
    ref.keydownEvents.subscribe(event => {
      if (event.key === 'Escape' && !event.defaultPrevented && this.closeOnEscape() && this.closable()) {
        event.preventDefault();
        ref.close();
      }
    });
    ref.closed.subscribe(() => {
      this.ref = null;
      if (this.destroyed) return;
      if (this.visible()) this.visibleChange.emit(false);
      this.onHide.emit();
    });
    queueMicrotask(() => {
      if (this.ref === ref) this.onShow.emit();
    });
  }
}

export const DialogModule = [UiDialog, UiTemplate] as const;
export const DrawerModule = DialogModule;
export { UiTemplate } from '../template.directive';
