import { NgClass } from '@angular/common';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  Component, ElementRef, Input, booleanAttribute, computed, forwardRef, inject, input, output, signal, viewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { addDays, addMonths, endOfMonth, format, isSameDay, isValid, parse, startOfMonth } from 'date-fns';
import { UiOverlayMotion } from '../overlay-motion';

type DateValue = Date | [Date, Date | null] | null;
type CalendarView = 'days' | 'months' | 'years';

let nextDateId = 0;

function calendarDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

@Component({
  selector: 'p-datepicker, p-calendar',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, NgClass, TranslatePipe],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiDatePicker), multi: true }],
  host: {
    class: 'ui-date-host',
    '[class.ui-control-filled]': 'value() !== null',
    '[attr.id]': 'null',
  },
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './date-picker.component.html',
})
export class UiDatePicker implements ControlValueAccessor {
  private readonly translate = inject(TranslateService);
  private readonly languageChange = toSignal(this.translate.onLangChange);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly uid = `ui-date-${++nextDateId}`;
  private readonly controlDisabled = signal(false);
  protected readonly today = calendarDay(new Date());
  private readonly draft = signal<string | null>(null);
  private restoringFocus = false;
  private propagateChange: (value: DateValue) => void = () => {};
  private propagateTouched: () => void = () => {};

  readonly inputId = input<string>();
  @Input('id') id?: string;
  readonly name = input<string>();
  readonly placeholder = input<string>();
  readonly dateFormat = input('mm/dd/yy');
  readonly selectionMode = input('single');
  readonly showIcon = input(false, { transform: booleanAttribute });
  readonly iconDisplay = input('button');
  readonly readonlyInput = input(false, { transform: booleanAttribute });
  readonly required = input(false, { transform: booleanAttribute });
  readonly showButtonBar = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly minDate = input<Date | null>();
  readonly maxDate = input<Date | null>();
  readonly styleClass = input<string>();
  readonly inputStyleClass = input<string>();
  readonly onSelect = output<Date>();

  protected readonly value = signal<DateValue>(null);
  protected readonly overlayMotion = new UiOverlayMotion();
  protected readonly isOpen = this.overlayMotion.isOpen;
  protected readonly isDisabled = computed(() => this.controlDisabled() || this.disabled());
  protected readonly active = signal(this.today);
  protected readonly month = signal(startOfMonth(this.today));
  protected readonly view = signal<CalendarView>('days');
  protected readonly fieldWidth = signal(0);
  protected readonly panelDirection = signal('ltr');
  protected readonly panelId = `${this.uid}-calendar`;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
  ];
  protected readonly range = computed(() => this.selectionMode() === 'range');
  private readonly locale = computed(() => this.languageChange()?.lang ?? this.translate.getCurrentLang() ?? 'en');
  private readonly monthFormat = computed(() => new Intl.DateTimeFormat(this.locale(), {
    month: 'long', calendar: 'gregory',
  }));
  private readonly shortMonthFormat = computed(() => new Intl.DateTimeFormat(this.locale(), {
    month: 'short', calendar: 'gregory',
  }));
  private readonly yearFormat = computed(() => new Intl.NumberFormat(this.locale(), {
    useGrouping: false,
  }));
  private readonly dayFormat = computed(() => new Intl.DateTimeFormat(this.locale(), {
    dateStyle: 'full', calendar: 'gregory',
  }));
  protected readonly weekdayLabels = computed(() => {
    const locale = this.locale();
    const short = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    const narrow = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    const long = new Intl.DateTimeFormat(locale, { weekday: 'long' });
    const sunday = new Date(2026, 0, 4);
    return Array.from({ length: 7 }, (_, index) => {
      const day = addDays(sunday, index);
      const label = short.format(day);
      return { label: locale.startsWith('en') ? label.slice(0, 2) : label, narrow: narrow.format(day), full: long.format(day) };
    });
  });
  protected readonly monthLabel = computed(() => this.monthFormat().format(this.month()));
  protected readonly yearLabel = computed(() => this.yearFormat().format(this.month().getFullYear()));
  private readonly decade = computed(() => Math.floor(this.month().getFullYear() / 10) * 10);
  protected readonly years = computed(() => Array.from({ length: 10 }, (_, offset) => this.decade() + offset));
  protected readonly decadeLabel = computed(() => `${this.yearFormat().format(this.decade())} – ${this.yearFormat().format(this.decade() + 9)}`);
  protected readonly months = computed(() => Array.from({ length: 12 }, (_, index) =>
    new Date(this.month().getFullYear(), index)));
  protected readonly days = computed(() => {
    const month = this.month();
    const first = addDays(month, -month.getDay());
    const weeks = Math.ceil((month.getDay() + endOfMonth(month).getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, index) => addDays(first, index));
  });
  private readonly datePattern = computed(() => this.dateFormat().replace(/yy/g, 'yyyy').replace(/mm/g, 'MM'));
  protected readonly displayText = computed(() => {
    const draft = this.draft();
    if (draft != null) return draft;
    const value = this.value();
    if (Array.isArray(value)) return value.filter((day): day is Date => day != null)
      .map(day => format(day, this.datePattern())).join(' - ');
    return value ? format(value, this.datePattern()) : '';
  });
  protected readonly canGoPrevious = computed(() => this.hasAvailablePeriod(this.periodStart(-1), this.periodMonths()));
  protected readonly canGoNext = computed(() => this.hasAvailablePeriod(this.periodStart(1), this.periodMonths()));
  protected readonly periodLabel = computed(() => {
    switch (this.view()) {
      case 'days': return { previous: 'sharedControls.previousMonth', next: 'sharedControls.nextMonth' };
      case 'months': return { previous: 'sharedControls.previousYear', next: 'sharedControls.nextYear' };
      case 'years': return { previous: 'sharedControls.previousYears', next: 'sharedControls.nextYears' };
    }
  });

  writeValue(value: DateValue): void {
    if (Array.isArray(value)) {
      this.value.set(isValid(value[0]) ? [value[0], isValid(value[1]) ? value[1] : null] : null);
    } else {
      this.value.set(value instanceof Date && isValid(value) ? value : null);
    }
    this.draft.set(null);
  }
  registerOnChange(callback: (value: DateValue) => void): void { this.propagateChange = callback; }
  registerOnTouched(callback: () => void): void { this.propagateTouched = callback; }
  setDisabledState(disabled: boolean): void {
    this.controlDisabled.set(disabled);
    if (disabled) this.close();
  }

  protected get controlId(): string { return this.inputId() ?? this.id ?? this.uid; }

  protected fieldFocused(): void {
    if (!this.restoringFocus) this.open();
  }

  protected open(focusDay = false): void {
    if (this.isDisabled() || this.isOpen()) return;
    const value = this.value();
    this.setVisibleMonth(Array.isArray(value) ? value[1] ?? value[0] : value ?? this.today);
    this.view.set('days');
    this.fieldWidth.set(this.field()?.nativeElement.parentElement?.getBoundingClientRect().width ?? 0);
    this.panelDirection.set(getComputedStyle(this.host).direction);
    this.overlayMotion.show(this.panel()?.nativeElement);
    if (focusDay) this.focusDay();
  }

  protected toggle(): void {
    if (this.isOpen()) this.close(true);
    else this.open(true);
  }

  protected animatePanel(): void {
    queueMicrotask(() => this.overlayMotion.enter(this.panel()?.nativeElement));
  }

  protected close(restoreFocus = false): void {
    if (!this.isOpen()) return;
    this.overlayMotion.hide(this.panel()?.nativeElement);
    if (restoreFocus) queueMicrotask(() => {
      if (this.isOpen()) return;
      this.restoringFocus = true;
      this.field()?.nativeElement.focus({ preventScroll: true });
      this.restoringFocus = false;
    });
  }

  protected outside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.host.contains(event.target)) this.close();
  }

  protected blur(event: FocusEvent): void {
    if (event.relatedTarget instanceof Node &&
      (this.host.contains(event.relatedTarget) || this.panel()?.nativeElement.contains(event.relatedTarget))) return;
    this.propagateTouched();
    this.close();
  }

  protected inputText(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.draft.set(text);
    if (!text.trim()) {
      this.setDate(null);
      return;
    }

    const range = this.range();
    const pattern = this.datePattern();
    const parts = range ? text.split(' - ') : [text];
    const dates = parts.map(part => parse(part.trim(), pattern, this.today));
    const [start, end] = dates;
    if (dates.length > 2 || dates.some(date => !isValid(date) || this.outOfBounds(date)) || (end && start > end)) {
      if (this.value() !== null) this.setDate(null);
      return;
    }

    // Parsing accepts a partial year while the user types. Keep the calendar in place until it is complete.
    const completeYear = !pattern.includes('yyyy') || /\b\d{4}\b/.test(parts[parts.length - 1]);
    if (this.isOpen() && completeYear) this.setVisibleMonth(end ?? start);
    this.setDate(range ? [start, end ?? null] : start);
  }

  protected select(day: Date): void {
    if (this.outOfBounds(day) || this.isDisabled()) return;
    this.draft.set(null);
    const existing = this.value();
    const date = calendarDay(day);
    const next: DateValue = !this.range() ? date
      : Array.isArray(existing) && !existing[1] && date >= existing[0] ? [existing[0], date] : [date, null];
    this.setDate(next);
    this.onSelect.emit(date);
    this.propagateTouched();
    if (!Array.isArray(next) || next[1]) this.close(true);
    else {
      this.active.set(day);
      this.month.set(startOfMonth(day));
      this.focusDay();
    }
  }

  protected clear(): void {
    this.draft.set(null);
    this.setDate(null);
    this.propagateTouched();
    this.close(true);
  }

  protected selectToday(): void { this.select(this.today); }
  protected isToday(day: Date): boolean { return isSameDay(day, this.today); }
  protected dayLabel(day: Date): string { return this.dayFormat().format(day); }
  protected shortMonthLabel(date: Date): string { return this.shortMonthFormat().format(date); }
  protected formatYear(year: number): string { return this.yearFormat().format(year); }

  protected selected(day: Date): boolean {
    const value = this.value();
    return Array.isArray(value) ? value.some(date => date != null && isSameDay(date, day)) : value != null && isSameDay(value, day);
  }

  protected insideRange(day: Date): boolean {
    const value = this.value();
    return Array.isArray(value) && value[1] != null && day > calendarDay(value[0]) && day < calendarDay(value[1]);
  }

  protected outOfBounds(day: Date): boolean {
    const min = this.minDate();
    const max = this.maxDate();
    return !!(min && day < calendarDay(min) || max && day > calendarDay(max));
  }

  protected navigatePeriod(delta: number): void {
    const start = this.periodStart(delta);
    if (this.hasAvailablePeriod(start, this.periodMonths())) this.setVisibleMonth(start);
  }

  protected showMonths(): void { this.switchView('months'); }
  protected showYears(): void { this.switchView('years'); }

  protected selectMonth(date: Date): void {
    this.setVisibleMonth(date);
    this.switchView('days');
  }

  protected selectYear(year: number): void {
    this.setVisibleMonth(new Date(year, this.month().getMonth()));
    this.switchView('months');
  }

  protected hasAvailableMonth(date: Date): boolean { return this.hasAvailablePeriod(date, 1); }
  protected hasAvailableYear(year: number): boolean { return this.hasAvailablePeriod(new Date(year, 0), 12); }

  private switchView(view: CalendarView): void {
    this.panel()?.nativeElement.focus({ preventScroll: true });
    this.view.set(view);
    if (view === 'days') this.focusDay();
    else requestAnimationFrame(() => {
      if (this.isOpen() && this.view() === view) {
        this.panel()?.nativeElement.querySelector<HTMLElement>('button[data-calendar-choice]:not(:disabled)')?.focus();
      }
    });
  }

  private periodMonths(): number {
    return this.view() === 'days' ? 1 : this.view() === 'months' ? 12 : 120;
  }

  private periodStart(direction: number): Date {
    const month = this.month();
    const start = this.view() === 'days' ? month
      : new Date(this.view() === 'months' ? month.getFullYear() : this.decade(), 0);
    return addMonths(start, this.periodMonths() * direction);
  }

  private hasAvailablePeriod(start: Date, months: number): boolean {
    const min = this.minDate();
    const max = this.maxDate();
    return (!min || endOfMonth(addMonths(start, months - 1)) >= calendarDay(min)) &&
      (!max || start <= calendarDay(max));
  }

  private setVisibleMonth(date: Date): void {
    let day = calendarDay(date);
    const min = this.minDate();
    const max = this.maxDate();
    if (min && day < min) day = calendarDay(min);
    if (max && day > max) day = calendarDay(max);
    this.active.set(day);
    this.month.set(startOfMonth(day));
  }

  protected fieldKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!this.isOpen()) this.open(true);
      else if (this.view() === 'days') this.focusDay();
    } else if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  }

  protected panelKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    if (!(event.target instanceof HTMLElement) || !event.target.matches('[data-day]')) return;
    const rtl = this.panelDirection() === 'rtl';
    const days: Record<string, number> = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7 };
    const active = this.active();
    const next = event.key === 'PageUp' ? addMonths(active, -1)
      : event.key === 'PageDown' ? addMonths(active, 1)
        : days[event.key] ? addDays(active, days[event.key]) : null;
    if (!next || this.outOfBounds(next)) return;
    event.preventDefault();
    this.active.set(next);
    this.month.set(startOfMonth(next));
    this.focusDay();
  }

  private focusDay(): void {
    // The overlay content and the selected day are created in the next render.
    requestAnimationFrame(() => {
      if (!this.isOpen()) return;
      const panel = this.panel()?.nativeElement;
      (panel?.querySelector<HTMLElement>('[data-day][tabindex="0"]:not(:disabled)') ??
        panel?.querySelector<HTMLElement>('[data-day]:not(:disabled)'))?.focus();
    });
  }

  private setDate(value: DateValue): void {
    this.value.set(value);
    this.propagateChange(value);
  }
}

export const DatePickerModule = UiDatePicker;
export const CalendarModule = UiDatePicker;
