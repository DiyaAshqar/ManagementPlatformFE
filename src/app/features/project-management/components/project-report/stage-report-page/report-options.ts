import { EMPTY, expand, map, Observable, reduce } from 'rxjs';

export interface ReportOption {
  label: string;
  value: number;
}

export function reportDirectoryOption(id: number | undefined, name: string | undefined): ReportOption | null {
  if (id == null || !Number.isSafeInteger(id) || id <= 0) return null;
  return { value: id, label: name?.trim() || `#${id}` };
}

interface ReportOptionsResponse<T> {
  succeeded?: boolean;
  data?: {
    succeeded?: boolean;
    data?: T[];
    totalPages?: number;
    hasNextPage?: boolean;
  };
}

export function loadReportOptions<T>(
  requestPage: (pageNumber: number, pageSize: number) => Observable<ReportOptionsResponse<T>>,
  optionFor: (item: T) => ReportOption | null,
): Observable<ReportOption[]> {
  const pageSize = 100;
  const loadPage = (pageNumber: number) => requestPage(pageNumber, pageSize).pipe(
    map(response => {
      if (response.succeeded === false || !response.data || response.data.succeeded === false) {
        throw new Error('Failed to load report options');
      }
      return { pageNumber, page: response.data };
    }),
  );

  return loadPage(1).pipe(
    expand(({ pageNumber, page }) => {
      const hasNextPage = page.totalPages == null ? page.hasNextPage : pageNumber < page.totalPages;
      return hasNextPage ? loadPage(pageNumber + 1) : EMPTY;
    }),
    reduce((options, { page }) => {
      for (const item of page.data ?? []) {
        const option = optionFor(item);
        if (option) options.push(option);
      }
      return options;
    }, [] as ReportOption[]),
  );
}
