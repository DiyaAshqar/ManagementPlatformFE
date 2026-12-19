import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, firstValueFrom, of, throwError } from 'rxjs';

import { ClientsClient, LookupClient, LookupType, UsersClient } from '../../../nswag/api-client';
import { AuthService } from '../../core/auth/services/auth.service';
import { LookupService } from './lookup.service';

describe('LookupService', () => {
  const authenticated = signal(true);
  let getAllLookups: jasmine.Spy;
  let getClients: jasmine.Spy;
  let service: LookupService;
  const { Currency, PaymentMethod, TaskType } = LookupType;

  beforeEach(() => {
    authenticated.set(true);
    // The backend returns the dictionary keys in lowercase.
    getAllLookups = jasmine.createSpy().and.callFake((types: string[]) =>
      of({ succeeded: true, data: Object.fromEntries(types.map((type) => [type.toLowerCase(), [{ id: 1, name: type }]])) }));
    getClients = jasmine.createSpy().and.callFake(() => of({ succeeded: true, data: [{ id: 1 }] }));
    TestBed.configureTestingModule({
      providers: [
        { provide: LookupClient, useValue: { getAllLookups } },
        { provide: UsersClient, useValue: {} },
        { provide: ClientsClient, useValue: { getAll: getClients } },
        { provide: AuthService, useValue: { isAuthenticated: authenticated } },
      ],
    });
    service = TestBed.inject(LookupService);
    TestBed.flushEffects();
  });

  it('asks for several types in one call, then only for the missing ones', async () => {
    const first = await firstValueFrom(service.get([PaymentMethod, Currency]));
    expect(first.paymentMethod[0].name).toBe('paymentMethod');
    await firstValueFrom(service.get([Currency, TaskType]));
    await firstValueFrom(service.get([PaymentMethod, TaskType]));
    expect(getAllLookups.calls.allArgs()).toEqual([[[PaymentMethod, Currency]], [[TaskType]]]);
  });

  it('shares a request that is still running', () => {
    const response = new Subject<unknown>();
    let requests = 0;
    getAllLookups.and.returnValue(new Subject());
    getAllLookups.and.callFake(() => { requests++; return response; });
    const results: unknown[] = [];
    service.get([Currency]).subscribe((value) => results.push(value));
    service.get([Currency]).subscribe((value) => results.push(value));
    response.next({ succeeded: true, data: { currency: [] } });
    response.complete();
    expect(requests).toBe(1);
    expect(results.length).toBe(2);
  });

  it('does not cache a failure, so retry works', async () => {
    getAllLookups.and.returnValue(throwError(() => new Error('offline')));
    await expectAsync(firstValueFrom(service.get([Currency]))).toBeRejectedWithError('offline');
    getAllLookups.and.returnValue(of({ succeeded: true, data: { currency: [{ id: 2, name: 'JOD' }] } }));
    expect((await firstValueFrom(service.get([Currency]))).currency[0].name).toBe('JOD');
  });

  it('reloads clients on request and forgets everything on logout', async () => {
    await firstValueFrom(service.clients());
    await firstValueFrom(service.clients());
    expect(getClients).toHaveBeenCalledTimes(1);
    service.refreshClients();
    await firstValueFrom(service.clients());
    expect(getClients).toHaveBeenCalledTimes(2);

    authenticated.set(false);
    TestBed.flushEffects();
    await firstValueFrom(service.clients());
    expect(getClients).toHaveBeenCalledTimes(3);
  });
});
