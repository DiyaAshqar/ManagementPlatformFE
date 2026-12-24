import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable, of, throwError } from 'rxjs';

import { resourceValue } from './resource.util';

describe('resourceValue', () => {
  const load = async (source: Observable<string[]>) => {
    const resource = TestBed.runInInjectionContext(() => rxResource({ stream: () => source }));
    await TestBed.inject(ApplicationRef).whenStable();
    return resource;
  };

  it('returns the loaded value', async () => {
    expect(resourceValue(await load(of(['a'])))).toEqual(['a']);
  });

  it('returns undefined instead of throwing when the request failed', async () => {
    const resource = await load(throwError(() => new Error('offline')));

    expect(resource.error()).toBeTruthy();
    expect(() => resource.value()).toThrow();
    expect(resourceValue(resource)).toBeUndefined();
  });
});
