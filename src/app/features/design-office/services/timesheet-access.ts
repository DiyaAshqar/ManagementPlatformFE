import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Roles, normalizeRoleName } from '../../../core/auth/models/auth.models';
import { AuthService } from '../../../core/auth/services/auth.service';

/** Who may see and set the hourly cost (ICON-64). "System Admin" is the backend's name for the admin role. */
const COST_RATE_ROLES = new Set(['System Admin', Roles.Admin, Roles.Owner, Roles.Accountant].map(normalizeRoleName));

export function canManageCostRates(roles: readonly string[]): boolean {
  return roles.some((role) => COST_RATE_ROLES.has(normalizeRoleName(role)));
}

/** Reads the roles itself: `AuthService.hasRole` always answers true for now, so `roleGuard` would let everyone in. */
export const costRatesGuard: CanActivateFn = () =>
  canManageCostRates(inject(AuthService).roles()) || inject(Router).createUrlTree(['/dashboard']);
