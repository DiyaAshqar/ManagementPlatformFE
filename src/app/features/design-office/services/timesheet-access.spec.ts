import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UrlTree, provideRouter } from '@angular/router';

import { AuthService } from '../../../core/auth/services/auth.service';
import { canManageCostRates, costRatesGuard } from './timesheet-access';

describe('cost rate access', () => {
  it('is for the admin, the owner and the accountant', () => {
    for (const role of ['System Admin', 'Admin', 'Owner', 'Accountant']) expect(canManageCostRates([role])).withContext(role).toBeTrue();
    for (const role of ['Engineer', 'Projects Manager', 'Viewer']) expect(canManageCostRates([role])).withContext(role).toBeFalse();
    expect(canManageCostRates([])).toBeFalse();
  });

  it('sends everyone else to the dashboard', () => {
    const roles = signal(['Engineer']);
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: { roles } }] });
    const run = () => TestBed.runInInjectionContext(() => costRatesGuard({} as never, {} as never));
    expect((run() as UrlTree).toString()).toBe('/dashboard');
    roles.set(['Owner']);
    expect(run()).toBeTrue();
  });
});
