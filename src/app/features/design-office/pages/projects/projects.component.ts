import { Component, DestroyRef, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { IconFieldModule } from 'primeng/iconfield';
import { InputIconModule } from 'primeng/inputicon';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { Subject, catchError, combineLatest, debounceTime, distinctUntilChanged, map, of, startWith, switchMap, tap } from 'rxjs';

import { GetProjectDto, ProjectScopeStepStatus, ProjectStatus } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BUSINESS_ENUMS } from '../../../../shared/models/business-enums';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { OfficeProjectApiService, ProjectListQuery, ProjectPosition, currentPosition } from '../../services/office-project-api.service';

/** Everything the list shows, as kept in the URL query string. */
export interface ProjectListFilters {
  title: string;
  clientId: number | null;
  scopeName: string;
  stepStatus: ProjectScopeStepStatus | null;
  status: ProjectStatus | null;
  page: number;
  size: number;
}

export const PROJECT_PAGE_SIZES = [10, 20, 50] as const;
const DEFAULT_SIZE = PROJECT_PAGE_SIZES[0];

const positiveInt = (value: string | null): number | null => {
  const number = Number(value);
  return value && Number.isInteger(number) && number > 0 ? number : null;
};

const oneOf = <T extends string>(values: readonly string[], value: string | null): T | null =>
  value && values.includes(value) ? value as T : null;

export function readProjectListFilters(params: ParamMap): ProjectListFilters {
  const size = positiveInt(params.get('size'));
  return {
    title: params.get('q')?.trim() ?? '',
    clientId: positiveInt(params.get('client')),
    scopeName: params.get('scope')?.trim() ?? '',
    stepStatus: oneOf<ProjectScopeStepStatus>(BUSINESS_ENUMS.projectScopeStepStatus, params.get('step')),
    status: oneOf<ProjectStatus>(BUSINESS_ENUMS.projectStatus, params.get('status')),
    page: positiveInt(params.get('page')) ?? 1,
    size: size && (PROJECT_PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_SIZE,
  };
}

/** The query string for the filters, leaving out every default so a clean URL means "no filters". */
export function projectListParams(filters: ProjectListFilters): Params {
  return {
    q: filters.title || null,
    client: filters.clientId ?? null,
    scope: filters.scopeName || null,
    step: filters.stepStatus ?? null,
    status: filters.status ?? null,
    page: filters.page > 1 ? filters.page : null,
    size: filters.size !== DEFAULT_SIZE ? filters.size : null,
  };
}

export function projectListQuery(filters: ProjectListFilters): ProjectListQuery {
  return {
    page: filters.page,
    size: filters.size,
    title: filters.title,
    clientId: filters.clientId ?? undefined,
    scopeName: filters.scopeName,
    stepStatus: filters.stepStatus ?? undefined,
    status: filters.status ?? undefined,
  };
}

const sameFilters = (a: ProjectListFilters, b: ProjectListFilters) =>
  (Object.keys(a) as (keyof ProjectListFilters)[]).every((key) => a[key] === b[key]);

interface ProjectRow {
  project: GetProjectDto;
  position: ProjectPosition | null;
}

/** Consultation projects register (ICON-48): server-side filters and paging, kept in the URL. */
@Component({
  selector: 'app-office-projects',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, IconFieldModule, InputIconModule, InputTextModule, SelectModule,
    TableModule, LoadErrorComponent, StatusBadgeComponent, BusinessDatePipe,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './projects.component.html',
})
export class OfficeProjectsComponent {
  private readonly api = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageSizes = PROJECT_PAGE_SIZES;
  protected readonly statusOptions = injectEnumOptions('projectStatus');
  protected readonly stepStatusOptions = injectEnumOptions('projectScopeStepStatus');
  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  protected readonly clientOptions = computed(() => (resourceValue(this.clients) ?? [])
    .filter((client) => client.id != null)
    .map((client) => ({ label: client.contactPerson?.trim() || `#${client.id}`, value: client.id! })));
  private readonly clientNames = computed(() => new Map(this.clientOptions().map((option) => [option.value, option.label])));

  protected readonly filters = signal<ProjectListFilters>(readProjectListFilters(this.route.snapshot.queryParamMap));
  protected readonly titleText = signal(this.filters().title);
  protected readonly scopeText = signal(this.filters().scopeName);
  protected readonly hasFilters = computed(() => {
    const { title, clientId, scopeName, stepStatus, status } = this.filters();
    return !!(title || clientId || scopeName || stepStatus || status);
  });

  protected readonly rows = signal<ProjectRow[]>([]);
  protected readonly totalRecords = signal(0);
  protected readonly loading = signal(true);
  /** True once a page has arrived; a later failure keeps that page on screen. */
  protected readonly loaded = signal(false);
  protected readonly failed = signal(false);

  private readonly reload$ = new Subject<void>();
  private readonly title$ = new Subject<string>();
  private readonly scope$ = new Subject<string>();

  constructor() {
    const filters$ = this.route.queryParamMap.pipe(map(readProjectListFilters), distinctUntilChanged(sameFilters));
    combineLatest([filters$, this.reload$.pipe(startWith(undefined))]).pipe(
      tap(([filters]) => {
        this.filters.set(filters);
        this.titleText.set(filters.title);
        this.scopeText.set(filters.scopeName);
        this.loading.set(true);
      }),
      // Errors are shown as toasts by the HTTP interceptors.
      switchMap(([filters]) => this.api.list(projectListQuery(filters)).pipe(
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
      this.rows.set(page.items.map((project) => ({ project, position: currentPosition(project) })));
      this.totalRecords.set(page.totalRecords);
      // A page past the end: go to the last page that has rows.
      if (!page.items.length && filters.page > 1) {
        this.update({ page: Math.max(1, Math.ceil(page.totalRecords / filters.size)) });
      }
    });

    this.title$.pipe(debounceTime(400), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((title) => this.setFilter({ title: title.trim() }));
    this.scope$.pipe(debounceTime(400), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((scopeName) => this.setFilter({ scopeName: scopeName.trim() }));
  }

  protected clientName(project: GetProjectDto): string {
    const id = project.clientId;
    return project.client?.trim() || (id == null ? '—' : this.clientNames().get(id) ?? `#${id}`);
  }

  protected onTitle(text: string): void {
    this.titleText.set(text);
    this.title$.next(text);
  }

  protected onScope(text: string): void {
    this.scopeText.set(text);
    this.scope$.next(text);
  }

  protected setClient(clientId: number | null): void {
    this.setFilter({ clientId: clientId ?? null });
  }

  protected setStepStatus(stepStatus: ProjectScopeStepStatus | null): void {
    this.setFilter({ stepStatus: stepStatus ?? null });
  }

  protected setStatus(status: ProjectStatus | null): void {
    this.setFilter({ status: status ?? null });
  }

  protected clearFilters(): void {
    this.titleText.set('');
    this.scopeText.set('');
    this.update({ title: '', clientId: null, scopeName: '', stepStatus: null, status: null, page: 1 });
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

  /** A filter change starts again from the first page. */
  private setFilter(patch: Partial<ProjectListFilters>): void {
    this.update({ ...patch, page: 1 });
  }

  private update(patch: Partial<ProjectListFilters>): void {
    const next = { ...this.filters(), ...patch };
    if (sameFilters(next, this.filters())) return;
    this.router.navigate([], { relativeTo: this.route, queryParams: projectListParams(next), replaceUrl: true });
  }
}
