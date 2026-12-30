import { CanDeactivateFn, Routes } from '@angular/router';

import { environment } from '../../../environments/environment';
import { costRatesGuard } from './services/timesheet-access';

/** Asks before leaving a quotation form with unsaved changes. */
const quoteFormGuard: CanDeactivateFn<{ canLeave(): Promise<boolean> }> = (form) => form.canLeave();

/** Engineering Office module — lazy-loaded under /office. */
export const OFFICE_ROUTES: Routes = [
  { path: '', redirectTo: 'projects', pathMatch: 'full' },
  {
    path: 'projects',
    title: 'sidebar.office.projects',
    loadComponent: () => import('./pages/projects/projects.component').then((m) => m.OfficeProjectsComponent),
  },
  {
    path: 'projects/:id',
    title: 'sidebar.office.projects',
    loadComponent: () => import('./pages/project-details/project-details.component').then((m) => m.OfficeProjectDetailsComponent),
  },
  {
    path: 'projects/:id/contract',
    title: 'sidebar.office.projects',
    loadComponent: () => import('./pages/project-contract/project-contract.component').then((m) => m.OfficeProjectContractComponent),
  },
  {
    path: 'projects/:id/expenses',
    title: 'sidebar.office.projects',
    loadComponent: () => import('./pages/project-expenses/project-expenses.component').then((m) => m.OfficeProjectExpensesComponent),
  },
  {
    path: 'projects/:id/drawings',
    title: 'sidebar.office.projects',
    loadComponent: () => import('./pages/drawings/drawings.component').then((m) => m.OfficeDrawingsComponent),
  },
  {
    path: 'projects/:id/stages/:stageId',
    title: 'sidebar.office.projects',
    loadComponent: () => import('./pages/stage-board/stage-board.component').then((m) => m.OfficeStageBoardComponent),
  },
  {
    path: 'quotes',
    title: 'sidebar.office.quotes',
    loadComponent: () => import('./pages/quote-list/quote-list.component').then((m) => m.OfficeQuoteListComponent),
  },
  {
    path: 'quotes/new',
    title: 'sidebar.office.quotes',
    loadComponent: () => import('./pages/quote-form/quote-form.component').then((m) => m.OfficeQuoteFormComponent),
    canDeactivate: [quoteFormGuard],
  },
  {
    path: 'quotes/:id',
    title: 'sidebar.office.quotes',
    loadComponent: () => import('./pages/quote-form/quote-form.component').then((m) => m.OfficeQuoteFormComponent),
    canDeactivate: [quoteFormGuard],
  },
  {
    path: 'quotes/:id/preview',
    title: 'sidebar.office.quotes',
    loadComponent: () => import('./pages/quote-details/quote-details.component').then((m) => m.OfficeQuoteDetailsComponent),
  },
  {
    path: 'stage-templates',
    title: 'sidebar.office.stageTemplates',
    loadComponent: () => import('./pages/template-list/template-list.component').then((m) => m.OfficeTemplateListComponent),
  },
  {
    path: 'stage-templates/new',
    title: 'sidebar.office.stageTemplates',
    loadComponent: () => import('./pages/template-builder/template-builder.component').then((m) => m.OfficeTemplateBuilderComponent),
  },
  {
    path: 'stage-templates/:id',
    title: 'sidebar.office.stageTemplates',
    loadComponent: () => import('./pages/template-builder/template-builder.component').then((m) => m.OfficeTemplateBuilderComponent),
  },
  {
    path: 'claims',
    title: 'sidebar.office.claims',
    loadComponent: () => import('./pages/claims/claims.component').then((m) => m.OfficeClaimsComponent),
  },
  {
    path: 'claims/:id',
    title: 'sidebar.office.claims',
    loadComponent: () => import('./pages/claim-details/claim-details.component').then((m) => m.OfficeClaimDetailsComponent),
  },
  {
    path: 'receipts',
    title: 'sidebar.office.receipts',
    loadComponent: () => import('./pages/receipts-page/receipts-page.component').then((m) => m.OfficeReceiptsPageComponent),
  },
  {
    path: 'expenses',
    title: 'sidebar.office.expenses',
    loadComponent: () => import('./pages/admin-expenses/admin-expenses.component').then((m) => m.OfficeAdminExpensesComponent),
  },
  {
    path: 'reports',
    title: 'sidebar.office.reports',
    loadComponent: () => import('./pages/reports/reports.component').then((m) => m.OfficeReportsComponent),
  },
  {
    // Hidden until the backend (ICON-53) is ready: the page runs on mock data.
    path: 'settings/cost-rates',
    canMatch: [() => environment.features.timesheet],
    canActivate: [costRatesGuard],
    loadComponent: () => import('./pages/cost-rates/cost-rates.component').then((m) => m.OfficeCostRatesComponent),
  },
  {
    path: 'clients/:id/statement',
    title: 'office.statement.title',
    loadComponent: () => import('./pages/client-statement/client-statement.component').then((m) => m.OfficeClientStatementComponent),
  },
];
