import { CanDeactivateFn, Routes } from '@angular/router';

/** Asks before leaving a quotation form with unsaved changes. */
const quoteFormGuard: CanDeactivateFn<{ canLeave(): Promise<boolean> }> = (form) => form.canLeave();

/** Engineering Office module — lazy-loaded under /office. */
export const OFFICE_ROUTES: Routes = [
  { path: '', redirectTo: 'projects', pathMatch: 'full' },
  {
    path: 'projects',
    loadComponent: () => import('./pages/projects/projects.component').then((m) => m.OfficeProjectsComponent),
  },
  {
    path: 'projects/new',
    loadComponent: () => import('./pages/project-form/project-form.component').then((m) => m.OfficeProjectFormComponent),
  },
  {
    path: 'projects/:id',
    loadComponent: () => import('./pages/project-details/project-details.component').then((m) => m.OfficeProjectDetailsComponent),
  },
  {
    path: 'projects/:id/edit',
    loadComponent: () => import('./pages/project-form/project-form.component').then((m) => m.OfficeProjectFormComponent),
  },
  {
    path: 'projects/:id/contract',
    loadComponent: () => import('./pages/project-contract/project-contract.component').then((m) => m.OfficeProjectContractComponent),
  },
  {
    path: 'projects/:id/expenses',
    loadComponent: () => import('./pages/project-expenses/project-expenses.component').then((m) => m.OfficeProjectExpensesComponent),
  },
  {
    path: 'projects/:id/drawings',
    loadComponent: () => import('./pages/drawings/drawings.component').then((m) => m.OfficeDrawingsComponent),
  },
  {
    path: 'projects/:id/stages/:stageId',
    loadComponent: () => import('./pages/stage-board/stage-board.component').then((m) => m.OfficeStageBoardComponent),
  },
  {
    path: 'quotes',
    loadComponent: () => import('./pages/quote-list/quote-list.component').then((m) => m.OfficeQuoteListComponent),
  },
  {
    path: 'quotes/new',
    loadComponent: () => import('./pages/quote-form/quote-form.component').then((m) => m.OfficeQuoteFormComponent),
    canDeactivate: [quoteFormGuard],
  },
  {
    path: 'quotes/:id',
    loadComponent: () => import('./pages/quote-form/quote-form.component').then((m) => m.OfficeQuoteFormComponent),
    canDeactivate: [quoteFormGuard],
  },
  {
    path: 'quotes/:id/preview',
    loadComponent: () => import('./pages/quote-details/quote-details.component').then((m) => m.OfficeQuoteDetailsComponent),
  },
  {
    path: 'stage-templates',
    loadComponent: () => import('./pages/template-list/template-list.component').then((m) => m.OfficeTemplateListComponent),
  },
  {
    path: 'stage-templates/new',
    loadComponent: () => import('./pages/template-builder/template-builder.component').then((m) => m.OfficeTemplateBuilderComponent),
  },
  {
    path: 'stage-templates/:id',
    loadComponent: () => import('./pages/template-builder/template-builder.component').then((m) => m.OfficeTemplateBuilderComponent),
  },
  {
    path: 'claims',
    loadComponent: () => import('./pages/claims/claims.component').then((m) => m.OfficeClaimsComponent),
  },
  {
    path: 'claims/:id',
    loadComponent: () => import('./pages/claim-details/claim-details.component').then((m) => m.OfficeClaimDetailsComponent),
  },
  {
    path: 'receipts',
    loadComponent: () => import('./pages/receipts-page/receipts-page.component').then((m) => m.OfficeReceiptsPageComponent),
  },
  {
    path: 'expenses',
    loadComponent: () => import('./pages/admin-expenses/admin-expenses.component').then((m) => m.OfficeAdminExpensesComponent),
  },
  {
    path: 'reports',
    loadComponent: () => import('./pages/reports/reports.component').then((m) => m.OfficeReportsComponent),
  },
  {
    path: 'clients/:id/statement',
    loadComponent: () => import('./pages/client-statement/client-statement.component').then((m) => m.OfficeClientStatementComponent),
  },
];
