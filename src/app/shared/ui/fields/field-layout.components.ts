import { Component, input, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'p-floatlabel',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-float-label p-floatlabel', '[class.ui-float-label-in]': 'variant() === "in"' },
})
export class UiFloatLabel {
  readonly variant = input('in');
}

@Component({
  selector: 'p-iconfield',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-icon-field p-iconfield', '[class.ui-icon-field-leading]': 'iconPosition() === "left"', '[class]': 'styleClass()' },
})
export class UiIconField {
  readonly iconPosition = input('right');
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-inputicon',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-input-icon p-inputicon', '[class]': 'styleClass()' },
})
export class UiInputIcon {
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-inputgroup',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-input-group p-inputgroup' },
})
export class UiInputGroup {}

export const FloatLabelModule = UiFloatLabel;
export const IconFieldModule = UiIconField;
export const InputIconModule = UiInputIcon;
export const InputGroupModule = UiInputGroup;
