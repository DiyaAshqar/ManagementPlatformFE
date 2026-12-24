import { NgClass } from '@angular/common';
import { Component, booleanAttribute, computed, forwardRef, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
const persianDigits = '۰۱۲۳۴۵۶۷۸۹';

@Component({
  selector: 'p-inputnumber',
  imports: [NgClass, TranslatePipe],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiNumberField), multi: true }],
  host: {
    class: 'ui-number-host',
    '[class.ui-control-filled]': 'value() !== null',
  },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-number-field p-inputnumber" [class]="styleClass()">
      <input class="ui-input p-inputtext ui-number-input p-inputnumber-input" [ngClass]="inputStyleClass()" type="text" role="spinbutton"
        [id]="inputId() ?? ''" [placeholder]="placeholder() ?? ''" [value]="display()" [disabled]="isDisabled()"
        [readOnly]="readonlyInput()" [inputMode]="maxFractionDigits() === 0 ? 'numeric' : 'decimal'"
        [attr.aria-valuemin]="min()" [attr.aria-valuemax]="max()" [attr.aria-valuenow]="value()"
        (focus)="startEdit($event)" (input)="edit($event)" (blur)="finishEdit($event)"
        (keydown.arrowup)="step(1, $event)" (keydown.arrowdown)="step(-1, $event)" />
      @if (showButtons()) {
        <div class="ui-number-buttons">
          <button type="button" [disabled]="isDisabled() || readonlyInput()"
            [attr.aria-label]="'sharedControls.increaseValue' | translate" (click)="step(1)">
            <i class="pi pi-chevron-up" aria-hidden="true"></i>
          </button>
          <button type="button" [disabled]="isDisabled() || readonlyInput()"
            [attr.aria-label]="'sharedControls.decreaseValue' | translate" (click)="step(-1)">
            <i class="pi pi-chevron-down" aria-hidden="true"></i>
          </button>
        </div>
      }
    </div>
  `,
})
export class UiNumberField implements ControlValueAccessor {
  readonly inputId = input<string>();
  readonly placeholder = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readonlyInput = input(false, { alias: 'readonly', transform: booleanAttribute });
  readonly showButtons = input(false, { transform: booleanAttribute });
  readonly useGrouping = input(true, { transform: booleanAttribute });
  readonly min = input<number>();
  readonly max = input<number>();
  readonly minFractionDigits = input(0);
  readonly maxFractionDigits = input<number>();
  readonly suffix = input<string>();
  readonly locale = input('en-US');
  readonly styleClass = input<string>();
  readonly inputStyleClass = input<string>();
  readonly onBlur = output<FocusEvent>();

  protected readonly value = signal<number | null>(null);
  private readonly draft = signal<string | null>(null);
  private readonly formDisabled = signal(false);
  protected readonly isDisabled = computed(() => this.formDisabled() || this.disabled());
  private readonly precision = computed(() => this.maxFractionDigits() ?? Math.max(3, this.minFractionDigits()));
  private readonly formatter = computed(() => new Intl.NumberFormat(this.locale(), {
    minimumFractionDigits: this.minFractionDigits(),
    maximumFractionDigits: this.precision(),
    useGrouping: this.useGrouping(),
  }));
  protected readonly display = computed(() => {
    const value = this.value();
    return this.draft() ?? (value == null ? '' : this.formatter().format(value) + (this.suffix() ?? ''));
  });

  private propagateChange: (value: number | null) => void = () => {};
  private propagateTouched: () => void = () => {};

  writeValue(value: number | null): void {
    this.value.set(value != null && Number.isFinite(value) ? value : null);
    this.draft.set(null);
  }
  registerOnChange(callback: (value: number | null) => void): void { this.propagateChange = callback; }
  registerOnTouched(callback: () => void): void { this.propagateTouched = callback; }
  setDisabledState(disabled: boolean): void { this.formDisabled.set(disabled); }

  protected startEdit(event: FocusEvent): void {
    if (this.readonlyInput()) return;
    const element = event.target as HTMLInputElement;
    const value = this.value();
    const digits = value == null ? '' : String(value);
    const caret = Math.min(element.selectionStart ?? digits.length, digits.length);
    this.draft.set(digits);
    element.value = digits;
    element.setSelectionRange(caret, caret);
  }

  protected edit(event: Event): void {
    const element = event.target as HTMLInputElement;
    const parts = this.formatter().formatToParts(12345.6);
    const group = parts.find(part => part.type === 'group')?.value;
    const decimal = parts.find(part => part.type === 'decimal')?.value ?? '.';
    let text = element.value.trim().replace(/[٠-٩۰-۹]/g, digit =>
      String(Math.max(arabicDigits.indexOf(digit), persianDigits.indexOf(digit))));
    if (group && group !== '.') text = text.replaceAll(group, '');
    text = text.replaceAll(decimal, '.').replace('٫', '.').replaceAll('٬', '');
    if (!/^-?(?:\d+(?:\.\d*)?|\.\d*)?$/.test(text) ||
      (text.split('.')[1]?.length ?? 0) > this.precision() || (this.precision() === 0 && text.includes('.'))) {
      element.value = this.display();
      return;
    }
    this.draft.set(text);
    if (element.value !== text) element.value = text;
    const value = parseFloat(text);
    this.commit(Number.isFinite(value) ? this.constrain(value) : null);
  }

  protected finishEdit(event: FocusEvent): void {
    this.draft.set(null);
    this.propagateTouched();
    this.onBlur.emit(event);
  }

  protected step(delta: number, event?: Event): void {
    if (this.isDisabled() || this.readonlyInput()) return;
    event?.preventDefault();
    const next = this.constrain((this.value() ?? 0) + delta);
    if (this.draft() != null) this.draft.set(String(next));
    this.commit(next);
  }

  private constrain(value: number): number {
    return Math.min(this.max() ?? Infinity, Math.max(this.min() ?? -Infinity, value));
  }

  private commit(value: number | null): void {
    if (Object.is(this.value(), value)) return;
    this.value.set(value);
    this.propagateChange(value);
  }
}

export const InputNumberModule = UiNumberField;
