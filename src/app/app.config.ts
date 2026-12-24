import { OVERLAY_DEFAULT_CONFIG } from '@angular/cdk/overlay';
import { DatePipe } from '@angular/common';
import { HttpClient, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { ApplicationConfig, importProvidersFrom, provideZoneChangeDetection } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { ConfirmationService, MessageService } from 'primeng/api';
import { DialogService } from 'primeng/dynamicdialog';

import { environment } from '../environments/environment';
import { AdvancesClient, AgreementClient, AttachmentClient, AuthClient, LookupClient, ProjectClient, ReportClient, TaskClient, SubTaskClient, ConstructorClient, SupplierClient, ExpenseClient, CurrencyClient, MaterialClient, MaterialCategoryClient, MaterialSubCategoryClient, UsersClient, FeaturesClient, PermissionsClient, RolesClient, ProjectWirClient, WirChecklistItemClient, ProjectStageClient, ClientsClient, QuotationsClient, ClaimsClient, TemplateClient, ProjectScopesClient, ProjectScopeStepsClient, ProjectScopeStepTasksClient, ProjectScopeStepSubTasksClient, ReceiptClient, API_BASE_URL } from '../nswag/api-client';
import { routes } from './app.routes';
import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { ErrorInterceptor } from './core/interceptors/error.interceptor';
import { LoadingInterceptor } from './core/interceptors/loading.interceptor';
import { SuccessInterceptor } from './core/interceptors/success.interceptor';

// Factory function for TranslateHttpLoader
export function createTranslateLoader(http: HttpClient) {
  return new TranslateHttpLoader(http, '/assets/i18n/', '.json');
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(
      withXhr(),
      withInterceptors([
        ErrorInterceptor,
        SuccessInterceptor,
        LoadingInterceptor,
        AuthInterceptor
      ])
    ),
    provideAnimationsAsync(),
    // Keeps dialogs and dropdowns in the page's z-index order; in the browser top layer they would cover the toasts.
    { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: false } },
    ConfirmationService,
    MessageService,
    DialogService,
    DatePipe,
    AdvancesClient,
    AgreementClient,
    AttachmentClient,
    AuthClient,
    LookupClient,
    ProjectClient,
    ReportClient,
    TaskClient,
    SubTaskClient,
    ConstructorClient,
    SupplierClient,
    ExpenseClient,
    CurrencyClient,
    MaterialClient,
    MaterialCategoryClient,
    MaterialSubCategoryClient,
    UsersClient,
    FeaturesClient,
    PermissionsClient,
    RolesClient,
    ProjectWirClient,
    WirChecklistItemClient,
    ProjectStageClient,
    ClientsClient,
    QuotationsClient,
    ClaimsClient,
    TemplateClient,
    ProjectScopesClient,
    ProjectScopeStepsClient,
    ProjectScopeStepTasksClient,
    ProjectScopeStepSubTasksClient,
    ReceiptClient,
    {
      provide: API_BASE_URL, useFactory: () => environment.nSwagUrl
    },
    importProvidersFrom(
      TranslateModule.forRoot({
        fallbackLang: 'en',
        loader: {
          provide: TranslateLoader,
          useFactory: createTranslateLoader,
          deps: [HttpClient]
        }
      })
    )
  ]
};
