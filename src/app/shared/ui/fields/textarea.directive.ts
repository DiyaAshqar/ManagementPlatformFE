import { booleanAttribute, Directive, ElementRef, inject, input } from '@angular/core';

@Directive({
  selector: 'textarea[pTextarea]',
  host: {
    class: 'ui-input ui-textarea p-textarea',
    '[class.ui-control-filled]': 'filled',
    '[class.ui-textarea-auto]': 'autoResize()',
  },
})
export class UiTextarea {
  readonly autoResize = input(false, { transform: booleanAttribute });
  private readonly element = inject<ElementRef<HTMLTextAreaElement>>(ElementRef).nativeElement;
  protected get filled(): boolean { return this.element.value.length > 0; }

  // Also handles values written by Angular forms and changes to the container width.
  private readonly resize = new ResizeObserver(() => this.fit());
  private lastWidth = -1;
  private lastHeight = -1;

  ngAfterViewInit(): void {
    if (!CSS.supports('field-sizing', 'content')) this.resize.observe(this.element);
  }

  ngDoCheck(): void {
    if (!CSS.supports('field-sizing', 'content')) this.fit();
  }

  ngOnDestroy(): void {
    this.resize.disconnect();
  }

  private fit(): void {
    if (!this.autoResize() || !this.element.offsetWidth) return;
    const width = this.element.offsetWidth;
    const height = this.element.scrollHeight;
    if (width === this.lastWidth && height === this.lastHeight) return;
    this.lastWidth = width;
    this.element.style.height = 'auto';
    const border = this.element.offsetHeight - this.element.clientHeight;
    this.element.style.height = `${this.element.scrollHeight + border}px`;
    this.lastHeight = this.element.scrollHeight;
  }
}

export const TextareaModule = UiTextarea;
