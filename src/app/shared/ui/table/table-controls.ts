import { NgTemplateOutlet } from '@angular/common';
import { AfterViewInit, Component, Directive, ElementRef, Renderer2, booleanAttribute, computed, contentChildren, inject, input, ChangeDetectionStrategy } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { UiTemplate } from '../template.directive';
import { UiTable } from './table.component';

@Directive({
  selector: 'th[pSortableColumn]',
  host: {
    '[class.ui-sortable-column]': '!disabled() && !!field()',
    '[attr.tabindex]': 'disabled() ? null : 0',
    '[attr.aria-sort]': 'sortDirection()',
    '(click)': 'sort($event)',
    '(keydown.enter)': 'sort($event)',
    '(keydown.space)': 'sort($event)',
  },
})
export class UiSortableColumn {
  readonly field = input.required<string>({ alias: 'pSortableColumn' });
  readonly disabled = input(false, { alias: 'pSortableColumnDisabled', transform: booleanAttribute });
  protected readonly table = inject(UiTable);
  protected readonly sortDirection = computed(() => {
    if (this.disabled()) return null;
    const order = this.table.sortOrderFor(this.field());
    return order === 1 ? 'ascending' : order === -1 ? 'descending' : 'none';
  });
  protected sort(event: Event): void {
    if (this.disabled()) return;
    if (event instanceof KeyboardEvent) event.preventDefault();
    const input = event as KeyboardEvent | MouseEvent;
    this.table.sort(this.field(), input.ctrlKey || input.metaKey || input.shiftKey);
  }
}

@Component({
  selector: 'p-sortIcon, p-sorticon',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <i class="pi ui-sort-icon p-sortable-column-icon" [class.pi-sort-alt]="order() === 0" [class.pi-sort-amount-up-alt]="order() === 1"
      [class.pi-sort-amount-down]="order() === -1" aria-hidden="true"></i>
  `,
})
export class UiSortIcon {
  readonly field = input.required<string>();
  private readonly table = inject(UiTable);
  protected readonly order = computed(() => this.table.sortOrderFor(this.field()));
}

@Directive({ selector: 'th[pResizableColumn]', host: { class: 'ui-resizable-column' } })
export class UiResizableColumn implements AfterViewInit {
  private readonly table = inject(UiTable);
  private readonly cell = inject<ElementRef<HTMLTableCellElement>>(ElementRef).nativeElement;
  private readonly renderer = inject(Renderer2);
  private listeners: (() => void)[] = [];
  private drag: { start: number; width: number; tableWidth: number; pointer: number; direction: number } | null = null;

  ngAfterViewInit(): void {
    const handle = this.renderer.createElement('span') as HTMLElement;
    this.renderer.addClass(handle, 'ui-column-resize');
    this.renderer.setAttribute(handle, 'role', 'separator');
    this.renderer.setAttribute(handle, 'tabindex', '0');
    this.renderer.setAttribute(handle, 'aria-orientation', 'vertical');
    this.renderer.appendChild(this.cell, handle);
    this.listeners = [
      this.renderer.listen(handle, 'click', (event: MouseEvent) => event.stopPropagation()),
      this.renderer.listen(handle, 'pointerdown', (event: PointerEvent) => {
        if (!this.table.resizableColumns()) return;
        event.preventDefault();
        event.stopPropagation();
        handle.setPointerCapture(event.pointerId);
        const widths = this.measure();
        this.drag = { ...widths, start: event.clientX, pointer: event.pointerId };
      }),
      this.renderer.listen(handle, 'pointermove', (event: PointerEvent) => {
        const drag = this.drag;
        if (drag && drag.pointer === event.pointerId) this.resize(drag, (event.clientX - drag.start) * drag.direction);
      }),
      this.renderer.listen(handle, 'lostpointercapture', () => { this.drag = null; }),
      this.renderer.listen(handle, 'keydown', (event: KeyboardEvent) => {
        if (!this.table.resizableColumns() || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.stopPropagation();
        event.preventDefault();
        const widths = this.measure();
        this.resize(widths, (event.key === 'ArrowRight' ? 12 : -12) * widths.direction);
      }),
    ];
  }
  ngOnDestroy(): void { this.listeners.forEach(dispose => dispose()); }
  private measure() {
    return {
      width: this.cell.getBoundingClientRect().width,
      tableWidth: this.cell.closest('table')?.getBoundingClientRect().width ?? 0,
      direction: getComputedStyle(this.cell).direction === 'rtl' ? -1 : 1,
    };
  }
  private resize(start: { width: number; tableWidth: number }, delta: number): void {
    const width = Math.max(48, start.width + delta);
    this.renderer.setStyle(this.cell, 'width', `${width}px`);
    this.renderer.setStyle(this.cell, 'minWidth', `${width}px`);
    if (this.table.columnResizeMode() === 'expand') {
      this.renderer.setStyle(this.cell.closest('table'), 'width', `${start.tableWidth + width - start.width}px`);
    }
  }
}

@Directive({ selector: 'tr[pEditableRow]' })
export class UiEditableRow {
  readonly row = input.required<unknown>({ alias: 'pEditableRow' });
  private readonly table = inject(UiTable);
  readonly editing = computed(() => this.table.isRowEditing(this.row()));
  start(): void { this.table.initRowEdit(this.row()); }
  finish(): void { this.table.finishRowEdit(this.row()); }
}

@Directive({
  selector: '[pInitEditableRow], [pSaveEditableRow], [pCancelEditableRow]',
  host: { '(click)': 'run()' },
})
export class UiRowEditAction {
  private readonly row = inject(UiEditableRow);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected run(): void {
    if (this.host.hasAttribute('pInitEditableRow')) this.row.start();
    else this.row.finish();
  }
}

@Component({
  selector: 'p-cellEditor, p-celleditor',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<ng-container *ngTemplateOutlet="selectedTemplate()" />',
})
export class UiCellEditor {
  private readonly row = inject(UiEditableRow);
  private readonly templates = contentChildren(UiTemplate);
  protected readonly selectedTemplate = computed(() => {
    const mode = this.row.editing() ? 'input' : 'output';
    return this.templates().find(template => template.name() === mode)?.template ?? null;
  });
}

@Component({
  selector: 'p-tableCheckbox, p-tablecheckbox, p-tableHeaderCheckbox, p-tableheadercheckbox',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <span class="ui-check">
      <input type="checkbox" [checked]="checked()" [indeterminate]="indeterminate()" [disabled]="!rows().length"
        [attr.aria-label]="(header ? 'sharedControls.selectAll' : 'sharedControls.selectRow') | translate"
        (change)="select($event)" />
      <span class="ui-check-indicator" aria-hidden="true">
        @if (checked()) { <i class="pi pi-check"></i> }
        @else if (indeterminate()) { <i class="pi pi-minus"></i> }
      </span>
    </span>
  `,
})
export class UiTableCheckbox {
  private readonly table = inject(UiTable);
  protected readonly header = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.localName === 'p-tableheadercheckbox';
  readonly value = input<unknown>();
  protected readonly rows = computed(() => this.header ? this.table.pageRows() : [this.value()]);
  protected readonly checked = computed(() => this.rows().length > 0 && this.rows().every(row => this.table.isSelected(row)));
  protected readonly indeterminate = computed(() => this.header && !this.checked() && this.rows().some(row => this.table.isSelected(row)));
  protected select(event: Event): void {
    this.table.toggleRows(this.rows(), (event.target as HTMLInputElement).checked);
  }
}
