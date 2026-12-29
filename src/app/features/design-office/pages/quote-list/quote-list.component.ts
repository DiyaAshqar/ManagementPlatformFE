import { Component, DestroyRef, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap, combineLatest, tap } from 'rxjs';

import { GetAllQuotationsQuery, QuotationDto, QuotationStatus, RequestParameter } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BUSINESS_ENUMS } from '../../../../shared/models/business-enums';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { QuotationApiService } from '../../services/quotation-api.service';

/** Everything the list shows, as kept in the URL query string. */
export interface QuoteListFilters {
  status: QuotationStatus | null;
  clientId: number | null;
  /** Calendar days as yyyy-MM-dd. */
  from: string | null;
  to: string | null;
  search: string;
  page: number;
  size: number;
}

export const QUOTE_PAGE_SIZES = [10, 20, 50] as const;
const DEFAULT_SIZE = QUOTE_PAGE_SIZES[0];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** Statuses whose quotation can still be changed. */
const EDITABLE: readonly (QuotationStatus | undefined)[] = [QuotationStatus.Draft, QuotationStatus.ChangesRequested];

const positiveInt = (value: string | null): number | null => {
  const number = Number(value);
  return value && Number.isInteger(number) && number > 0 ? number : null;
};

export function readQuoteListFilters(params: ParamMap): QuoteListFilters {
  const status = params.get('status');
  const day = (key: string) => {
    const value = params.get(key);
    return value && DAY.test(value) ? value : null;
  };
  const size = positiveInt(params.get('size'));
  return {
    status: (BUSINESS_ENUMS.quotationStatus as readonly string[]).includes(status ?? '') ? status as QuotationStatus : null,
    clientId: positiveInt(params.get('client')),
    from: day('from'),
    to: day('to'),
    search: params.get('q')?.trim() ?? '',
    page: positiveInt(params.get('page')) ?? 1,
    size: size && (QUOTE_PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_SIZE,
  };
}

/** The query string for the filters, leaving out every default so a clean URL means "no filters". */
export function quoteListParams(filters: QuoteListFilters): Params {
  return {
    status: filters.status ?? null,
    client: filters.clientId ?? null,
    from: filters.from ?? null,
    to: filters.to ?? null,
    q: filters.search || null,
    page: filters.page > 1 ? filters.page : null,
    size: filters.size !== DEFAULT_SIZE ? filters.size : null,
  };
}

/** A calendar day sent as UTC midnight, so it is the same day on the server whatever the time zone. */
const utcDay = (day: string | null): Date | undefined => {
  if (!day) return undefined;
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date));
};

export function quoteListQuery(filters: QuoteListFilters): GetAllQuotationsQuery {
  return new GetAllQuotationsQuery({
    requestParameter: new RequestParameter({
      pageNumber: filters.page,
      pageSize: filters.size,
      filter: filters.search || undefined,
    }),
    status: filters.status ?? undefined,
    clientId: filters.clientId ?? undefined,
    dateFrom: utcDay(filters.from),
    dateTo: utcDay(filters.to),
  });
}

const sameFilters = (a: QuoteListFilters, b: QuoteListFilters) =>
  (Object.keys(a) as (keyof QuoteListFilters)[]).every((key) => a[key] === b[key]);

const toDay = (date: Date | null): string | null => date && Number.isFinite(date.getTime())
  ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  : null;

const fromDay = (day: string | null): Date | null => {
  if (!day) return null;
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
};

/** Quotations register (ICON-45): server-side filters and paging, kept in the URL. */
@Component({
  selector: 'app-office-quote-list',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DatePickerModule, IconFieldModule, InputIconModule, InputTextModule,
    SelectModule, TableModule, LoadErrorComponent, StatusBadgeComponent, BusinessDatePipe, MoneyPipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './quote-list.component.html',
})
export class OfficeQuoteListComponent {
  private readonly api = inject(QuotationApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly lookups = inject(LookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSizes = QUOTE_PAGE_SIZES;
  protected readonly statusOptions = injectEnumOptions('quotationStatus');
  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  protected readonly clientOptions = computed(() => (resourceValue(this.clients) ?? [])
    .filter((client) => client.id != null)
    .map((client) => ({ label: client.contactPerson?.trim() || `#${client.id}`, value: client.id! })));
  private readonly clientNames = computed(() => new Map(this.clientOptions().map((option) => [option.value, option.label])));

  protected readonly filters = signal<QuoteListFilters>(readQuoteListFilters(this.route.snapshot.queryParamMap));
  protected readonly searchText = signal(this.filters().search);
  protected readonly fromDate = computed(() => fromDay(this.filters().from));
  protected readonly toDate = computed(() => fromDay(this.filters().to));
  protected readonly hasFilters = computed(() => {
    const { status, clientId, from, to, search } = this.filters();
    return !!(status || clientId || from || to || search);
  });

  protected readonly quotations = signal<QuotationDto[]>([]);
  protected readonly totalRecords = signal(0);
  protected readonly loading = signal(true);
  /** True once a page has arrived; a later failure keeps that page on screen. */
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);

  private readonly reload$ = new Subject<void>();
  private readonly search$ = new Subject<string>();

  constructor() {
    const filters$ = this.route.queryParamMap.pipe(map(readQuoteListFilters), distinctUntilChanged(sameFilters));
    combineLatest([filters$, this.reload$.pipe(startWith(undefined))]).pipe(
      tap(([filters]) => {
        this.filters.set(filters);
        this.searchText.set(filters.search);
        this.loading.set(true);
      }),
      // Errors are shown as toasts by the HTTP interceptors.
      switchMap(([filters]) => this.api.list(quoteListQuery(filters)).pipe(
        map((page) => ({ filters, page })),
        catchError(() => of({ filters, page: null })),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ filters, page }) => {
      this.loading.set(false);
      if (!page) {
        this.failed.set(true);
        return;
      }
      this.failed.set(false);
      this.loaded.set(true);
      this.quotations.set(page.items);
      this.totalRecords.set(page.totalRecords);
      // A page past the end (e.g. after deleting its last row): go to the last page that has rows.
      if (!page.items.length && filters.page > 1) {
        this.update({ page: Math.max(1, Math.ceil(page.totalRecords / filters.size)) });
      }
    });

    this.search$.pipe(debounceTime(400), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((search) => this.setFilter({ search: search.trim() }));
  }

  protected clientName(id: number | undefined): string {
    return id == null ? '—' : this.clientNames().get(id) ?? `#${id}`;
  }

  protected canEdit(quotation: QuotationDto): boolean {
    return EDITABLE.includes(quotation.status);
  }

  /** An approved quotation is a contract, and its project links back to it. */
  protected canDelete(quotation: QuotationDto): boolean {
    return quotation.status !== QuotationStatus.Approved && !quotation.projectId;
  }

  protected onSearch(text: string): void {
    this.searchText.set(text);
    this.search$.next(text);
  }

  protected setStatus(status: QuotationStatus | null): void {
    this.setFilter({ status: status ?? null });
  }

  protected setClient(clientId: number | null): void {
    this.setFilter({ clientId: clientId ?? null });
  }

  protected setFrom(date: Date | null): void {
    this.setFilter({ from: toDay(date) });
  }

  protected setTo(date: Date | null): void {
    this.setFilter({ to: toDay(date) });
  }

  protected clearFilters(): void {
    this.searchText.set('');
    this.update({ status: null, clientId: null, from: null, to: null, search: '', page: 1 });
  }

  protected changePage(event: TableLazyLoadEvent): void {
    const size = event.rows || DEFAULT_SIZE;
    const page = Math.floor((event.first ?? 0) / size) + 1;
    const current = this.filters();
    if (page === current.page && size === current.size) return;
    this.update({ page: size === current.size ? page : 1, size });
  }

  protected retry(): void {
    this.reload$.next();
  }

  protected async remove(quotation: QuotationDto): Promise<void> {
    if (!(await this.confirm.delete(quotation.referenceNumber || quotation.title || `#${quotation.id}`))) return;
    this.api.delete(quotation.id!).subscribe({
      next: () => {
        const { page } = this.filters();
        if (this.quotations().length === 1 && page > 1) this.update({ page: page - 1 });
        else this.reload$.next();
      },
      error: () => undefined,
    });
  }

  /** A filter change starts again from the first page. */
  private setFilter(patch: Partial<QuoteListFilters>): void {
    this.update({ ...patch, page: 1 });
  }

  private update(patch: Partial<QuoteListFilters>): void {
    const next = { ...this.filters(), ...patch };
    if (sameFilters(next, this.filters())) return;
    this.router.navigate([], { relativeTo: this.route, queryParams: quoteListParams(next), replaceUrl: true });
  }
}
