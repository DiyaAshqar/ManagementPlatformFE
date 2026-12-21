import { OperatorFunction, map } from 'rxjs';

/** The envelope every backend endpoint returns. */
export interface ApiEnvelope<T> {
  succeeded?: boolean;
  message?: string;
  errors?: string[];
  data?: T;
}

/** Paged lists nest a page (itself shaped like an envelope) inside the envelope. */
export interface ApiPage<T> {
  data?: T[];
  pageNumber?: number;
  pageSize?: number;
  totalRecords?: number;
}

export interface PagedResult<T> {
  items: T[];
  pageNumber: number;
  pageSize: number;
  totalRecords: number;
}

/** A request that reached the server but came back with `succeeded: false`. */
export class ApiResponseError extends Error {
  constructor(message: string | undefined, readonly errors: readonly string[] = []) {
    super(message || errors[0] || 'The request did not succeed.');
    this.name = 'ApiResponseError';
  }
}

/** Emits `data`, or fails with ApiResponseError when the envelope is unsuccessful or empty. */
export function unwrap<T>(): OperatorFunction<ApiEnvelope<T>, NonNullable<T>> {
  return map((response) => readData(response));
}

/** Same as `unwrap` for paged lists, with every paging field filled in. */
export function unwrapPaged<T>(): OperatorFunction<ApiEnvelope<ApiPage<T>>, PagedResult<T>> {
  return map((response) => toPagedResult(readData(response)));
}

/** For pages that carry extra fields (e.g. the claims summary): `unwrap()` first, then read both. */
export function toPagedResult<T>(page: ApiPage<T>): PagedResult<T> {
  const items = page.data ?? [];
  return {
    items,
    pageNumber: page.pageNumber ?? 1,
    pageSize: page.pageSize ?? items.length,
    totalRecords: page.totalRecords ?? items.length,
  };
}

function readData<T>(response: ApiEnvelope<T>): NonNullable<T> {
  if (!response?.succeeded || response.data === undefined || response.data === null) {
    throw new ApiResponseError(response?.message, response?.errors);
  }
  return response.data;
}

/**
 * Validation messages from a failed request, by field: `{ name: ['...'], dateto: ['...'] }`.
 * Field names are lower-cased and cut at the first dot or bracket, so `Steps[0].Name` is `steps`.
 */
export function readFieldErrors(error: unknown): Record<string, string[]> {
  const candidate = error as { response?: unknown; errors?: unknown } | null;
  let body: unknown = candidate;
  if (typeof candidate?.response === 'string') {
    try { body = JSON.parse(candidate.response); } catch { body = null; }
  }
  const errors = (body as { errors?: unknown } | null)?.errors;
  if (!errors || typeof errors !== 'object' || Array.isArray(errors)) return {};
  const result: Record<string, string[]> = {};
  for (const [path, messages] of Object.entries(errors as Record<string, unknown>)) {
    const field = path.replace(/^\$\./, '').split(/[.[]/)[0].toLowerCase();
    const list = (Array.isArray(messages) ? messages : [messages]).filter((message): message is string => typeof message === 'string');
    if (list.length) result[field] = [...(result[field] ?? []), ...list];
  }
  return result;
}

/** The backend's own message for a failed request (`{ succeeded: false, message }`), if it sent one. */
export function readErrorMessage(error: unknown): string | null {
  if (error instanceof ApiResponseError) return error.message || null;
  const response = (error as { response?: unknown } | null)?.response;
  if (typeof response !== 'string') return null;
  try {
    const message = (JSON.parse(response) as { message?: unknown } | null)?.message;
    return typeof message === 'string' && message.trim() ? message : null;
  } catch {
    return null;
  }
}
