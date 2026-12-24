import { Component, ElementRef, booleanAttribute, computed, forwardRef, inject, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

let nextCheckId = 0;

@Component({
  selector: 'p-checkbox, p-toggleswitch',
  template: `
    <span class="ui-check" [class.ui-switch]="switch" [class.p-checkbox]="!switch" [class.p-toggleswitch]="switch">
      <input type="checkbox" [id]="inputId() ?? uid" [checked]="checked()" [disabled]="isDisabled()"
        [attr.role]="switch ? 'switch' : null" [attr.aria-label]="ariaLabel()"
        (change)="change($event)" (blur)="markTouched()" />
      <span class="ui-check-indicator" aria-hidden="true">
        @if (!switch && checked()) { <i class="pi pi-check"></i> }
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiCheck), multi: true }],
})
export class UiCheck implements ControlValueAccessor {
  protected readonly uid = `ui-check-${++nextCheckId}`;
  protected readonly switch = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.localName === 'p-toggleswitch';
  readonly binary = input(true, { transform: booleanAttribute });
  readonly inputId = input<string>();
  readonly ariaLabel = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly onChange = output<{ originalEvent: Event; checked: boolean }>();
  protected readonly checked = signal(false);
  private readonly formDisabled = signal(false);
  protected readonly isDisabled = computed(() => this.formDisabled() || this.disabled());
  private propagateChange: (checked: boolean) => void = () => {};
  private propagateTouched: () => void = () => {};

  writeValue(checked: boolean | null): void { this.checked.set(!!checked); }
  registerOnChange(callback: (checked: boolean) => void): void { this.propagateChange = callback; }
  registerOnTouched(callback: () => void): void { this.propagateTouched = callback; }
  setDisabledState(disabled: boolean): void { this.formDisabled.set(disabled); }

  protected change(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.checked.set(checked);
    this.propagateChange(checked);
    this.onChange.emit({ originalEvent: event, checked });
  }

  protected markTouched(): void { this.propagateTouched(); }
}

export const CheckboxModule = UiCheck;
export const ToggleSwitchModule = UiCheck;
