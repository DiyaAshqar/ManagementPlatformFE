import { OverlayContainer } from '@angular/cdk/overlay';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';

import { UiDatePicker } from './date-picker.component';
import { UiFloatLabel } from './field-layout.components';
import { UiNumberField } from './number-field.component';
import { UiSelect } from './select.component';
import { UiTextarea } from './textarea.directive';
import { UiTemplate } from '../template.directive';

@Component({
  imports: [UiSelect, UiTemplate, UiDatePicker, UiFloatLabel, UiNumberField, UiTextarea, FormsModule, ReactiveFormsModule],
  template: `
    <label for="vendor">Vendor</label>
    <p-select inputId="vendor" [formControl]="vendor" [options]="vendors" [group]="true"
      optionLabel="name" optionValue="id" [filter]="true" [showClear]="true">
      <ng-template pTemplate="selectedItem" let-vendor><b>{{ vendor.name }}</b></ng-template>
    </p-select>
    <p-multiselect inputId="stages" [options]="stages" [(ngModel)]="selectedStages" />
    <p-datepicker inputId="date" dateFormat="yy-mm-dd" selectionMode="range" [showIcon]="true"
      [minDate]="minimumDate" [maxDate]="maximumDate" [(ngModel)]="dates" />
    <p-inputnumber inputId="amount" [minFractionDigits]="3" [maxFractionDigits]="3" [min]="0"
      [formControl]="amount" />
    <p-floatlabel variant="in">
      <textarea id="description" pTextarea [formControl]="description"></textarea>
      <label for="description">Description</label>
    </p-floatlabel>
  `,
})
class FieldHarness {
  vendor = new FormControl<number | null>(1);
  vendors = [{ label: 'Contractors', items: [{ id: 1, name: 'Alpha' }, { id: 2, name: 'Málaga' }] }];
  stages = ['Structure', 'Finishing'];
  selectedStages = ['Structure'];
  minimumDate = new Date(2026, 10, 25);
  maximumDate = new Date(2026, 10, 30);
  dates: [Date, Date | null] | null = null;
  amount = new FormControl(1500.5);
  description = new FormControl('Existing notes');
}

describe('Shared form controls', () => {
  let fixture: ComponentFixture<FieldHarness>;
  let overlay: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [FieldHarness, TranslateModule.forRoot()] });
    fixture = TestBed.createComponent(FieldHarness);
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('uses projected labels and selects and clears a grouped reactive-form option', async () => {
    const control: HTMLButtonElement = fixture.nativeElement.querySelector('#vendor');
    expect(control.querySelector('b')?.textContent).toBe('Alpha');
    control.focus();
    control.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const filter = overlay.querySelector<HTMLInputElement>('input[type="search"]')!;
    expect(document.activeElement).toBe(filter);
    filter.value = 'malaga';
    filter.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(overlay.querySelectorAll('[role="option"]').length).toBe(1);
    filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.vendor.value).toBe(2);
    expect(fixture.componentInstance.vendor.touched).toBeTrue();

    fixture.nativeElement.querySelector('.ui-select-clear').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.vendor.value).toBeNull();
    fixture.componentInstance.vendor.disable();
    fixture.detectChanges();
    expect(control.disabled).toBeTrue();
  });

  it('keeps multiple values selected in the list', () => {
    fixture.nativeElement.querySelector('#stages').click();
    fixture.detectChanges();
    overlay.querySelectorAll<HTMLElement>('[role="option"]')[1].click();
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedStages).toEqual(['Structure', 'Finishing']);
    expect(overlay.querySelectorAll('[aria-selected="true"]').length).toBe(2);
  });

  it('opens an empty select without activating an option until keyboard navigation', async () => {
    const vendor = fixture.componentInstance.vendor;
    vendor.reset();
    fixture.detectChanges();
    const control: HTMLButtonElement = fixture.nativeElement.querySelector('#vendor');
    control.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const filter = overlay.querySelector<HTMLInputElement>('input[type="search"]')!;
    const pressKey = (key: string) => {
      filter.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
    };
    expect(control.getAttribute('aria-expanded')).toBe('true');
    expect(filter.getAttribute('aria-activedescendant')).toBeNull();
    expect(overlay.querySelector('.ui-select-option-active, [aria-selected="true"]')).toBeNull();

    pressKey('Enter');
    expect(vendor.value).toBeNull();
    expect(control.getAttribute('aria-expanded')).toBe('true');

    pressKey('ArrowDown');
    const firstOption = overlay.querySelector('[role="option"]')!;
    expect(filter.getAttribute('aria-activedescendant')).toBe(firstOption.id);
    expect(firstOption.getAttribute('aria-selected')).toBe('false');
    pressKey('Enter');
    expect(vendor.value).toBe(1);
  });

  it('restores the search focus when a select is reopened while closing', async () => {
    const control: HTMLButtonElement = fixture.nativeElement.querySelector('#vendor');
    control.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const filter = overlay.querySelector<HTMLInputElement>('input[type="search"]')!;
    filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(control.getAttribute('aria-expanded')).toBe('false');

    control.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(control.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(overlay.querySelector('input[type="search"]'));
  });

  it('enforces date bounds and publishes a two-day calendar range', () => {
    fixture.nativeElement.querySelector('.ui-date-trigger').click();
    fixture.detectChanges();
    const days = [...overlay.querySelectorAll<HTMLButtonElement>('[data-day]')];
    expect(days.filter(button => !button.disabled).map(button => button.textContent?.trim())).toEqual(['25', '26', '27', '28', '29', '30']);
    days.find(button => !button.disabled && button.textContent?.trim() === '27')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.dates).toEqual([new Date(2026, 10, 27), null]);
    days.find(button => !button.disabled && button.textContent?.trim() === '29')!.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.dates).toEqual([new Date(2026, 10, 27), new Date(2026, 10, 29)]);
    expect(fixture.nativeElement.querySelector('#date').value).toBe('2026-11-27 - 2026-11-29');
  });

  it('jumps to a permitted year and month and keeps the calendar closed after selection', async () => {
    fixture.componentInstance.maximumDate = new Date(2027, 1, 10);
    fixture.detectChanges();
    const field: HTMLInputElement = fixture.nativeElement.querySelector('#date');
    field.focus();
    fixture.detectChanges();
    overlay.querySelector<HTMLButtonElement>('button[aria-label="sharedControls.chooseYear"]')!.click();
    fixture.detectChanges();

    const choice = (label: string) => [...overlay.querySelectorAll<HTMLButtonElement>('[data-calendar-choice]')]
      .find(button => button.textContent?.trim() === label)!;
    expect(choice('2025').disabled).toBeTrue();
    choice('2027').click();
    fixture.detectChanges();
    expect(choice('Mar').disabled).toBeTrue();
    choice('Feb').click();
    fixture.detectChanges();

    for (const date of ['5', '6']) {
      [...overlay.querySelectorAll<HTMLButtonElement>('[data-day]:not(:disabled)')]
        .find(button => button.textContent?.trim() === date)!.click();
      fixture.detectChanges();
    }
    expect(field.getAttribute('aria-expanded')).toBe('false');
    const closingPanel = overlay.querySelector<HTMLElement>('.ui-date-panel');
    if (closingPanel) {
      expect(closingPanel.inert).toBeTrue();
      await Promise.all(closingPanel.getAnimations().map(animation => animation.finished));
    }
    await fixture.whenStable();
    fixture.detectChanges();
    expect(field.value).toBe('2027-02-05 - 2027-02-06');
    expect(overlay.querySelector('.ui-date-panel')).toBeNull();
  });

  it('floats the textarea label for an existing value and resets it when cleared', () => {
    const field: HTMLTextAreaElement = fixture.nativeElement.querySelector('#description');
    expect(field.classList.contains('ui-control-filled')).toBeTrue();

    fixture.componentInstance.description.reset();
    fixture.detectChanges();
    expect(field.classList.contains('ui-control-filled')).toBeFalse();
  });

  it('stores a number and applies the app precision after editing', () => {
    const amount: HTMLInputElement = fixture.nativeElement.querySelector('#amount');
    expect(amount.value).toBe('1,500.500');
    amount.dispatchEvent(new FocusEvent('focus'));
    amount.value = '٢٥٠٠٫٥';
    amount.dispatchEvent(new Event('input'));
    amount.dispatchEvent(new FocusEvent('blur'));
    fixture.detectChanges();
    expect(fixture.componentInstance.amount.value).toBe(2500.5);
    expect(amount.value).toBe('2,500.500');
  });
});
