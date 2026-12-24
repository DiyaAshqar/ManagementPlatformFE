import { Injectable, effect, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, shareReplay, throwError } from 'rxjs';

import { ClientDto, ClientsClient, LookupClient, LookupDto, LookupType, UserDto, UsersClient } from '../../../nswag/api-client';
import { AuthService } from '../../core/auth/services/auth.service';
import { unwrap } from '../utils/api-response.util';
import { getLookupData } from '../utils/lookup.util';

const USERS = 'users';
const CLIENTS = 'clients';

/**
 * Dropdown sources, cached in memory until logout.
 *
 * In a component: `lookups = rxResource({ stream: () => this.lookupService.get([LookupType.Currency]) })`,
 * then `resourceValue(this.lookups)`, `lookups.isLoading()` and `<app-load-error (retry)="lookups.reload()" />`.
 * Failed requests are never cached, so a retry always asks the server again.
 */
@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly lookupClient = inject(LookupClient);
  private readonly usersClient = inject(UsersClient);
  private readonly clientsClient = inject(ClientsClient);
  private readonly cache = new Map<string, Observable<unknown>>();

  constructor() {
    const auth = inject(AuthService);
    effect(() => {
      if (!auth.isAuthenticated()) this.cache.clear();
    });
  }

  /** Several lookup types in one call; only the types not cached yet are requested. */
  get<T extends LookupType>(types: readonly T[]): Observable<Record<T, LookupDto[]>> {
    if (!types.length) return of({} as Record<T, LookupDto[]>);

    const missing = [...new Set(types)].filter((type) => !this.cache.has(type));
    if (missing.length) {
      const request = this.remember(missing, this.lookupClient.getAllLookups(missing).pipe(unwrap()));
      for (const type of missing) {
        this.cache.set(type, request.pipe(map((data) => getLookupData(data, type) ?? [])));
      }
    }
    return forkJoin(
      Object.fromEntries(types.map((type) => [type, this.cache.get(type)!])),
    ) as Observable<Record<T, LookupDto[]>>;
  }

  users(): Observable<UserDto[]> {
    return this.list(USERS, () => this.usersClient.getAllUserDropdown().pipe(unwrap()));
  }

  clients(): Observable<ClientDto[]> {
    return this.list(CLIENTS, () => this.clientsClient.getAll().pipe(unwrap()));
  }

  /** Call after adding or editing a client so the next dropdown shows it. */
  refreshClients(): void {
    this.cache.delete(CLIENTS);
  }

  private list<T>(key: string, load: () => Observable<T>): Observable<T> {
    if (!this.cache.has(key)) this.cache.set(key, this.remember([key], load()));
    return this.cache.get(key) as Observable<T>;
  }

  /** Shares one request between all callers and forgets it if it fails. */
  private remember<T>(keys: readonly string[], source: Observable<T>): Observable<T> {
    return source.pipe(
      catchError((error: unknown) => {
        keys.forEach((key) => this.cache.delete(key));
        return throwError(() => error);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
  }
}
