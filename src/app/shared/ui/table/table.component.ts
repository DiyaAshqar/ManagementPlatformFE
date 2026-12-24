import { NgClass, NgStyle, NgTemplateOutlet } from '@angular/common';
import { Component, OnChanges, OnInit, SimpleChanges, booleanAttribute, computed, contentChildren, input, model, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { UiSelect } from '../fields/select.component';
import { UiTemplate } from '../template.directive';

export interface UiTableSort {
  field: string;
  order: number;
}

export interface UiTableLazyLoadEvent {
  first: number;
  rows: number;
  sortField?: string;
  sortOrder?: number;
  multiSortMeta?: UiTableSort[];
}

function readField(row: unknown, field: string): unknown {
  return field.split('.').reduce<unknown>((item, key) =>
    item != null && typeof item === 'object' ? (item as Record<string, unknown>)[key] : undefined, row);
}

@Component({
  selector: 'p-table',
  imports: [NgClass, NgStyle, NgTemplateOutlet, FormsModule, UiSelect, TranslatePipe],
  templateUrl: './table.component.html',
  host: { class: 'ui-table-host' },
  changeDetection: ChangeDetectionStrategy.Eager,
  exportAs: 'pTable',
})
export class UiTable implements OnChanges, OnInit {
  readonly value = input<readonly unknown[] | null>();
  readonly first = input(0);
  readonly rows = input(10);
  readonly totalRecords = input<number>();
  readonly rowsPerPageOptions = input<readonly number[] | null>();
  readonly paginator = input(false, { transform: booleanAttribute });
  readonly showCurrentPageReport = input(false, { transform: booleanAttribute });
  readonly currentPageReportTemplate = input('{first}–{last} / {totalRecords}');
  readonly lazy = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly scrollable = input(false, { transform: booleanAttribute });
  readonly resizableColumns = input(false, { transform: booleanAttribute });
  readonly columnResizeMode = input('fit');
  readonly sortMode = input('single');
  readonly sortField = input<string | null>();
  readonly sortOrder = input<number | null>();
  readonly multiSortMeta = input<readonly UiTableSort[] | null>();
  readonly globalFilterFields = input<readonly string[]>();
  readonly editMode = input<string>();
  readonly dataKey = input<string>();
  readonly tableStyle = input<Record<string, string | number>>();
  readonly styleClass = input<string>();
  readonly selection = model<any[]>([]);
  readonly onLazyLoad = output<UiTableLazyLoadEvent>();

  private readonly templates = contentChildren(UiTemplate);
  private readonly offset = signal(0);
  protected readonly pageSize = signal(10);
  protected readonly sorting = signal<UiTableSort[]>([]);
  private readonly search = signal('');
  private readonly editingKeys = signal(new Set<unknown>());
  private readonly compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  protected readonly filteredRows = computed(() => {
    const rows = this.value() ?? [];
    if (this.lazy()) return rows;
    const query = this.search();
    const fields = this.globalFilterFields() ?? [];
    const filtered = query ? rows.filter(row =>
      fields.some(field => String(readField(row, field) ?? '').toLocaleLowerCase().includes(query))) : rows;
    const sort = this.sorting();
    return sort.length ? [...filtered].sort((a, b) => this.compareRows(a, b, sort)) : filtered;
  });
  protected readonly count = computed(() => this.lazy() ? this.totalRecords() ?? this.filteredRows().length : this.filteredRows().length);
  protected readonly totalPages = computed(() => Math.max(1, Math.ceil(this.count() / this.pageSize())));
  protected readonly currentFirst = computed(() =>
    this.paginator() ? this.lazy() ? this.offset() : Math.min(this.offset(), (this.totalPages() - 1) * this.pageSize()) : 0);
  protected readonly page = computed(() => Math.floor(this.currentFirst() / this.pageSize()) + 1);
  protected readonly pageLinks = computed(() => {
    if (!this.count()) return [];
    const total = this.totalPages();
    const firstLink = Math.max(1, Math.min(this.page() - 2, total - 4));
    return Array.from({ length: Math.min(5, total) }, (_, index) => firstLink + index);
  });
  readonly pageRows = computed(() => {
    const rows = this.filteredRows();
    if (this.lazy() || !this.paginator()) return rows;
    return rows.slice(this.currentFirst(), this.currentFirst() + this.pageSize());
  });
  protected readonly pageReport = computed(() => {
    const total = this.count();
    return this.currentPageReportTemplate()
      .replaceAll('{first}', String(total ? this.currentFirst() + 1 : 0))
      .replaceAll('{last}', String(Math.min(total, this.currentFirst() + this.pageSize())))
      .replaceAll('{totalRecords}', String(total))
      .replaceAll('{currentPage}', String(this.page()))
      .replaceAll('{totalPages}', String(this.totalPages()));
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['first']) this.offset.set(Math.max(0, this.first()));
    if (changes['rows']) this.pageSize.set(Math.max(1, this.rows()));
    if (changes['sortField'] || changes['sortOrder'] || changes['multiSortMeta'] || changes['sortMode']) {
      const field = this.sortField();
      this.sorting.set(this.sortMode() === 'multiple'
        ? [...(this.multiSortMeta() ?? [])]
        : field ? [{ field, order: this.sortOrder() ?? 1 }] : []);
    }
  }

  ngOnInit(): void {
    if (this.lazy()) queueMicrotask(() => this.emitPage());
  }

  protected template(name: string) {
    return this.templates().find(template => template.name() === name)?.template ?? null;
  }

  protected go(page: number): void {
    const offset = (Math.min(this.totalPages(), Math.max(1, page)) - 1) * this.pageSize();
    if (this.currentFirst() === offset) return;
    this.offset.set(offset);
    this.emitPage();
  }

  protected setPageSize(rows: number): void {
    this.pageSize.set(rows);
    this.offset.set(0);
    this.emitPage();
  }

  sort(field: string, additive: boolean): void {
    const current = this.sortOrderFor(field);
    const next = { field, order: current === 1 ? -1 : 1 };
    if (additive && this.sortMode() === 'multiple') {
      const sort = this.sorting();
      this.sorting.set(current ? sort.map(item => item.field === field ? next : item) : [...sort, next]);
    } else {
      this.sorting.set([next]);
    }
    this.offset.set(0);
    this.emitPage();
  }

  sortOrderFor(field: string): number { return this.sorting().find(item => item.field === field)?.order ?? 0; }

  filterGlobal(query: string): void {
    this.search.set(query.trim().toLocaleLowerCase());
    this.offset.set(0);
  }

  initRowEdit(row: unknown): void {
    this.editingKeys.update(keys => new Set(keys).add(this.key(row)));
  }

  finishRowEdit(row: unknown): void {
    this.editingKeys.update(keys => new Set([...keys].filter(key => !Object.is(key, this.key(row)))));
  }

  isRowEditing(row: unknown): boolean { return this.editMode() === 'row' && this.editingKeys().has(this.key(row)); }
  isSelected(row: unknown): boolean { return this.selection().some(item => Object.is(this.key(item), this.key(row))); }

  toggleRows(rows: readonly unknown[], checked: boolean): void {
    if (checked) this.selection.set([...this.selection(), ...rows.filter(row => !this.isSelected(row))]);
    else this.selection.set(this.selection().filter(item => !rows.some(row => Object.is(this.key(item), this.key(row)))));
  }

  private key(row: unknown): unknown {
    const dataKey = this.dataKey();
    return dataKey ? readField(row, dataKey) ?? row : row;
  }

  private emitPage(): void {
    if (!this.lazy()) return;
    const sort = this.sorting();
    const [firstSort] = sort;
    this.onLazyLoad.emit({
      first: this.offset(),
      rows: this.pageSize(),
      sortField: firstSort?.field,
      sortOrder: firstSort?.order,
      multiSortMeta: this.sortMode() === 'multiple' ? sort : undefined,
    });
  }

  private compareRows(first: unknown, second: unknown, sort: UiTableSort[]): number {
    for (const { field, order } of sort) {
      const a = readField(first, field);
      const b = readField(second, field);
      if (Object.is(a, b)) continue;
      if (a == null || b == null) return (a == null ? -1 : 1) * order;
      const comparison = typeof a === 'number' && typeof b === 'number' ? a - b
        : a instanceof Date && b instanceof Date ? a.getTime() - b.getTime()
          : this.compare.compare(String(a), String(b));
      if (comparison) return comparison * order;
    }
    return 0;
  }
}
