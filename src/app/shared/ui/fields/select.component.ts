import { NgStyle, NgTemplateOutlet } from '@angular/common';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import {
  Component, ElementRef, Injector, Input, afterNextRender, booleanAttribute, computed, contentChildren, forwardRef, inject, input, output, signal, viewChild,
  ChangeDetectionStrategy
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../../core/services/language.service';
import { UiTemplate } from '../template.directive';
import { UiOverlayMotion } from '../overlay-motion';

export interface UiSelectFilterEvent {
  originalEvent: Event;
  filter: string;
}

interface SelectOption {
  item: unknown;
  label: string;
  value: unknown;
  disabled: boolean;
}

interface SelectGroup {
  item?: unknown;
  label?: string;
  options: SelectOption[];
}

let nextSelectId = 0;
const searchText = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

function field(item: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) =>
    value != null && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, item);
}

@Component({
  selector: 'p-select, p-dropdown, p-multiSelect, p-multiselect',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin, NgStyle, NgTemplateOutlet, TranslatePipe],
  host: {
    class: 'ui-select-host',
    '[class.ui-control-filled]': 'hasValue()',
    '[attr.id]': 'null',
  },
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => UiSelect), multi: true }],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './select.component.html',
})
export class UiSelect implements ControlValueAccessor {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly uid = `ui-select-${++nextSelectId}`;
  private readonly templates = contentChildren(UiTemplate);
  private readonly control = viewChild<ElementRef<HTMLElement>>('control');
  private readonly filterInput = viewChild<ElementRef<HTMLInputElement>>('filterInput');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly controlDisabled = signal(false);
  private readonly multiple = this.host.localName === 'p-multiselect';
  private readonly value = signal<unknown>(null);

  readonly inputId = input<string>();
  readonly ariaLabel = input<string>();
  @Input('id') id?: string;
  readonly name = input<string>();
  readonly options = input<readonly unknown[] | null>();
  readonly placeholder = input<string>();
  readonly optionLabel = input('');
  readonly optionValue = input('');
  readonly dataKey = input('');
  readonly group = input(false, { transform: booleanAttribute });
  readonly optionGroupChildren = input('items');
  readonly optionGroupLabel = input('label');
  readonly filter = input(false, { transform: booleanAttribute });
  readonly filterPlaceholder = input<string>();
  readonly filterBy = input('');
  readonly resetFilterOnHide = input(true, { transform: booleanAttribute });
  readonly showClear = input(false, { transform: booleanAttribute });
  readonly editable = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly showHeader = input(true, { transform: booleanAttribute });
  readonly display = input('comma');
  /** As in PrimeNG: past this many choices the field shows a count instead of the names. */
  readonly maxSelectedLabels = input<number | null | undefined>(3);
  readonly styleClass = input<string>();
  readonly panelStyle = input<Record<string, string | number>>();
  // This overlay attaches to the document, including callers that explicitly set appendTo="body".
  readonly appendTo = input<unknown>();

  readonly onChange = output<{ originalEvent: Event; value: any }>();
  readonly onFilter = output<UiSelectFilterEvent>();
  readonly onHide = output<void>();
  readonly onBlur = output<FocusEvent>();

  protected readonly listId = `${this.uid}-options`;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
  ];
  protected readonly isMulti = this.multiple;
  protected readonly isDisabled = computed(() => this.disabled() || this.controlDisabled());
  protected readonly overlayMotion = new UiOverlayMotion();
  protected readonly isOpen = this.overlayMotion.isOpen;
  protected readonly panelWidth = signal(0);
  protected readonly panelDirection = signal('ltr');
  protected readonly query = signal('');
  protected readonly activeOption = signal<SelectOption | null>(null);

  private readonly groups = computed<SelectGroup[]>(() => {
    const options = this.options() ?? [];
    return this.group()
      ? options.map(item => ({
        item,
        label: String(field(item, this.optionGroupLabel()) ?? ''),
        options: ((field(item, this.optionGroupChildren()) ?? []) as unknown[]).map(child => this.toOption(child)),
      }))
      : [{ options: options.map(item => this.toOption(item)) }];
  });
  protected readonly visibleGroups = computed(() => {
    const query = searchText(this.query().trim());
    const filterFields = this.filterBy().split(',').map(key => key.trim()).filter(Boolean);
    if (!query) return this.groups();
    return this.groups().map(group => ({
      ...group,
      options: group.options.filter(option => {
        const labels = filterFields.length ? filterFields.map(key => field(option.item, key)) : [option.label];
        return labels.some(label => searchText(String(label ?? '')).includes(query));
      }),
    })).filter(group => group.options.length > 0);
  });
  protected readonly visibleOptions = computed(() => this.visibleGroups().flatMap(group => group.options));
  protected readonly selected = computed(() => this.groups().flatMap(group => group.options).filter(option => this.isSelected(option)));
  protected readonly hasValue = computed(() => this.multiple ? this.values().length > 0 : this.value() != null && this.value() !== '');
  protected readonly editableLabel = computed(() => this.selected()[0]?.label ?? String(this.value() ?? ''));
  protected readonly selectedLabel = computed(() => {
    const separator = this.language.currentLanguage().startsWith('ar') ? '، ' : ', ';
    return this.selected().map(option => option.label).join(separator);
  });
  protected readonly isEveryVisibleSelected = computed(() => {
    const options = this.visibleOptions().filter(option => !option.disabled);
    return options.length > 0 && options.every(option => this.isSelected(option));
  });
  private readonly values = computed<unknown[]>(() => {
    const value = this.value();
    return Array.isArray(value) ? value : [];
  });
  private propagateChange: (value: unknown) => void = () => {};
  private propagateTouched: () => void = () => {};

  writeValue(value: unknown): void { this.value.set(value); }
  registerOnChange(callback: (value: unknown) => void): void { this.propagateChange = callback; }
  registerOnTouched(callback: () => void): void { this.propagateTouched = callback; }
  setDisabledState(disabled: boolean): void {
    this.controlDisabled.set(disabled);
    if (disabled) this.close();
  }

  protected get controlId(): string { return this.inputId() ?? this.id ?? this.uid; }

  protected template(name: string) {
    return this.templates().find(template => template.name() === name)?.template ?? null;
  }

  protected toggle(): void {
    if (this.isOpen()) this.close(true);
    else this.open();
  }

  private open(): void {
    if (this.isDisabled() || this.isOpen()) return;
    const panel = this.panel()?.nativeElement;
    if (this.resetFilterOnHide()) this.query.set('');
    this.panelWidth.set(this.host.getBoundingClientRect().width);
    this.panelDirection.set(getComputedStyle(this.host).direction);
    this.overlayMotion.show(panel);
    this.activeOption.set(this.visibleOptions().find(option => !option.disabled && this.isSelected(option)) ?? null);
    if (panel?.isConnected) afterNextRender(() => this.focusKeyboardTarget(), { injector: this.injector });
  }

  protected focusPanel(): void {
    queueMicrotask(() => {
      if (!this.isOpen()) return;
      this.overlayMotion.enter(this.panel()?.nativeElement);
      this.focusKeyboardTarget();
    });
  }

  private focusKeyboardTarget(): void {
    if (!this.isOpen()) return;
    const target = this.filterInput() ?? this.control();
    target?.nativeElement.focus({ preventScroll: true });
  }

  protected close(restoreFocus = false): void {
    if (!this.isOpen()) return;
    this.overlayMotion.hide(this.panel()?.nativeElement);
    this.propagateTouched();
    if (restoreFocus) {
      queueMicrotask(() => {
        if (!this.isOpen()) this.control()?.nativeElement.focus();
      });
    }
    this.onHide.emit();
  }

  protected outside(event: MouseEvent): void {
    if (event.target instanceof Node && !this.host.contains(event.target)) this.close();
  }

  protected blur(event: FocusEvent): void {
    const next = event.relatedTarget;
    if (next instanceof Node && (this.host.contains(next) || this.panel()?.nativeElement.contains(next))) return;
    if (this.isOpen()) this.close();
    else this.propagateTouched();
    this.onBlur.emit(event);
  }

  protected filterOptions(event: Event): void {
    const query = (event.target as HTMLInputElement).value;
    this.query.set(query);
    this.activeOption.set(query.trim() ? this.firstEnabled() : null);
    this.onFilter.emit({ originalEvent: event, filter: query });
  }

  protected edit(event: Event): void {
    this.commit((event.target as HTMLInputElement).value, event);
  }

  protected keydown(event: KeyboardEvent): void {
    const inputEvent = event.target instanceof HTMLInputElement;
    if (event.key === 'Escape' && this.isOpen()) {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
    } else if (event.key === 'Tab' || (event.target !== this.control()?.nativeElement &&
      event.target !== this.filterInput()?.nativeElement)) {
      return;
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || (!inputEvent && ['Home', 'End'].includes(event.key))) {
      event.preventDefault();
      const opening = !this.isOpen();
      if (opening) this.open();
      if (!this.isOpen() || (opening && this.activeOption())) return;

      const options = this.visibleOptions().filter(option => !option.disabled);
      const index = options.indexOf(this.activeOption()!);
      const last = options.length - 1;
      let next: number;
      switch (event.key) {
        case 'Home': next = 0; break;
        case 'End': next = last; break;
        case 'ArrowDown': next = Math.min(index + 1, last); break;
        default: next = index === -1 ? last : Math.max(index - 1, 0);
      }
      const option = options[next];
      this.activeOption.set(option ?? null);
      if (option) {
        this.panel()?.nativeElement.ownerDocument.getElementById(this.optionId(option))?.scrollIntoView({ block: 'nearest' });
      }
    } else if (this.isOpen() && (event.key === 'Enter' || (event.key === ' ' && !inputEvent))) {
      event.preventDefault();
      const active = this.activeOption();
      if (active && this.visibleOptions().includes(active)) this.choose(active, event);
    }
  }

  protected optionId(option?: SelectOption): string {
    return `${this.listId}-${option ? this.visibleOptions().indexOf(option) : -1}`;
  }

  protected activate(option: SelectOption): void {
    if (!option.disabled) this.activeOption.set(option);
  }

  protected isSelected(option: SelectOption): boolean {
    return this.multiple ? this.values().some(value => this.sameValue(value, option.value)) : this.sameValue(this.value(), option.value);
  }

  protected choose(option: SelectOption, event: Event): void {
    if (option.disabled || this.isDisabled()) return;
    const value = this.multiple
      ? this.isSelected(option) ? this.values().filter(value => !this.sameValue(value, option.value)) : [...this.values(), option.value]
      : option.value;
    this.commit(value, event);
    if (!this.multiple) this.close(true);
  }

  protected clear(event: MouseEvent): void {
    if (this.isDisabled()) return;
    this.commit(this.multiple ? [] : null, event);
    this.control()?.nativeElement.focus();
  }

  protected toggleAll(event: Event): void {
    const options = this.visibleOptions().filter(option => !option.disabled);
    const value = this.isEveryVisibleSelected()
      ? this.values().filter(value => !options.some(option => this.sameValue(value, option.value)))
      : [...this.values(), ...options.filter(option => !this.isSelected(option)).map(option => option.value)];
    this.commit(value, event);
  }

  private firstEnabled(): SelectOption | null {
    return this.visibleOptions().find(option => !option.disabled) ?? null;
  }

  private toOption(item: unknown): SelectOption {
    const label = this.optionLabel() ? field(item, this.optionLabel()) : field(item, 'label') ?? item;
    const value = this.optionValue() ? field(item, this.optionValue()) : field(item, 'value') ?? item;
    return { item, label: String(label ?? ''), value, disabled: field(item, 'disabled') === true };
  }

  private sameValue(a: unknown, b: unknown): boolean {
    if (Object.is(a, b)) return true;
    const key = this.dataKey();
    return !!key && field(a, key) !== undefined && Object.is(field(a, key), field(b, key));
  }

  private commit(value: unknown, event: Event): void {
    this.value.set(value);
    this.propagateChange(value);
    this.onChange.emit({ originalEvent: event, value });
  }
}

export type SelectFilterEvent = UiSelectFilterEvent;
export const SelectModule = [UiSelect, UiTemplate] as const;
export const MultiSelectModule = SelectModule;
export const DropdownModule = SelectModule;
export { UiTemplate } from '../template.directive';
