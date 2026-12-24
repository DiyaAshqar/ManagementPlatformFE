import { NgClass } from '@angular/common';
import { Component, booleanAttribute, forwardRef, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'p-selectbutton',
  imports: [NgClass],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiSegmented), multi: true }],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-segmented p-selectbutton" [ngClass]="styleClass()" role="group">
      @for (item of options(); track $index) {
        <button class="ui-button ui-button-outlined ui-button-secondary" type="button" [disabled]="disabled()"
          [attr.aria-pressed]="value() === item[optionValue()]" (click)="select(item[optionValue()])">
          {{ item[optionLabel()] }}
        </button>
      }
    </div>
  `,
})
export class UiSegmented implements ControlValueAccessor {
  readonly options = input<readonly Record<string, unknown>[]>([]);
  readonly optionLabel = input('label');
  readonly optionValue = input('value');
  readonly allowEmpty = input(true, { transform: booleanAttribute });
  readonly styleClass = input<string>();
  protected readonly value = signal<unknown>(null);
  protected readonly disabled = signal(false);
  private propagateChange: (value: unknown) => void = () => {};
  private propagateTouched: () => void = () => {};

  writeValue(value: unknown): void { this.value.set(value); }
  registerOnChange(callback: (value: unknown) => void): void { this.propagateChange = callback; }
  registerOnTouched(callback: () => void): void { this.propagateTouched = callback; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }
  protected select(value: unknown): void {
    if (this.value() === value && !this.allowEmpty()) return;
    const next = this.value() === value ? null : value;
    this.value.set(next);
    this.propagateChange(next);
    this.propagateTouched();
  }
}

export const SelectButtonModule = UiSegmented;
