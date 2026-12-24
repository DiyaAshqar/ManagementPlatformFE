import { NgClass } from '@angular/common';
import { Component, booleanAttribute, computed, forwardRef, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'p-password',
  imports: [NgClass, TranslatePipe],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiPassword), multi: true }],
  host: { class: 'ui-password-host', '[class.ui-control-filled]': '!!value()' },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-password p-password" [ngClass]="styleClass()">
      <input class="ui-input p-inputtext ui-password-input p-password-input" [ngClass]="inputStyleClass()" [id]="inputId() ?? ''"
        [type]="unmasked() ? 'text' : 'password'" [attr.autocomplete]="autocomplete()" [disabled]="disabled()"
        [placeholder]="placeholder() ?? ''" [value]="value()" (input)="edit($event)"
        (focus)="focused.set(true)" (blur)="blur()" />
      @if (toggleMask()) {
        <button type="button" class="ui-password-toggle" [disabled]="disabled()"
          [attr.aria-label]="(unmasked() ? 'sharedControls.hidePassword' : 'sharedControls.showPassword') | translate"
          (click)="unmasked.update(toggle)">
          <i class="pi" [class.pi-eye]="!unmasked()" [class.pi-eye-slash]="unmasked()" aria-hidden="true"></i>
        </button>
      }
      @if (feedback() && focused() && value()) {
        <div class="ui-password-feedback" role="status">
          <meter [value]="strength()" min="0" max="3" [attr.aria-label]="'sharedControls.passwordStrength' | translate"></meter>
          {{ ('sharedControls.passwordStrength' + strength()) | translate }}
        </div>
      }
    </div>
  `,
})
export class UiPassword implements ControlValueAccessor {
  readonly inputId = input<string>();
  readonly autocomplete = input('current-password');
  readonly placeholder = input<string>();
  readonly styleClass = input<string>();
  readonly inputStyleClass = input<string>();
  readonly toggleMask = input(false, { transform: booleanAttribute });
  readonly feedback = input(true, { transform: booleanAttribute });
  protected readonly value = signal('');
  protected readonly disabled = signal(false);
  protected readonly focused = signal(false);
  protected readonly unmasked = signal(false);
  protected readonly toggle = (value: boolean) => !value;
  protected readonly strength = computed(() => {
    const value = this.value();
    if (value.length < 6) return 1;
    if (value.length >= 10 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /[\d\W]/.test(value)) return 3;
    return 2;
  });
  private propagateChange: (value: string) => void = () => {};
  private propagateTouched: () => void = () => {};

  writeValue(value: string | null): void { this.value.set(value ?? ''); }
  registerOnChange(callback: (value: string) => void): void { this.propagateChange = callback; }
  registerOnTouched(callback: () => void): void { this.propagateTouched = callback; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }
  protected edit(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.value.set(value);
    this.propagateChange(value);
  }
  protected blur(): void {
    this.focused.set(false);
    this.propagateTouched();
  }
}

export const PasswordModule = UiPassword;
