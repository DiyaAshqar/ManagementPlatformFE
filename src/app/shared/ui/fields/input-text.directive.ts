import { Directive, ElementRef, inject } from '@angular/core';

@Directive({
  selector: 'input[pInputText]',
  host: { class: 'ui-input p-inputtext', '[class.ui-control-filled]': 'filled' },
})
export class UiInputText {
  private readonly element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
  protected get filled(): boolean { return this.element.value.length > 0; }
}

export const InputTextModule = UiInputText;
