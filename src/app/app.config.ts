import { OVERLAY_DEFAULT_CONFIG } from '@angular/cdk/overlay';
import { DatePipe } from '@angular/common';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { TitleStrategy, provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { ConfirmationService, MessageService } from 'primeng/api';
import { DialogService } from 'primeng/dynamicdialog';

import { environment } from '../environments/environment';
import { AdvancesClient, AgreementClient, AttachmentClient, AuthClient, LookupClient, ProjectClient, ReportClient, TaskClient, SubTaskClient, ConstructorClient, SupplierClient, ExpenseClient, CurrencyClient, MaterialClient, MaterialCategoryClient, MaterialSubCategoryClient, UsersClient, FeaturesClient, PermissionsClient, RolesClient, ProjectWirClient, WirChecklistItemClient, ProjectStageClient, ClientsClient, QuotationsClient, ClaimsClient, TemplateClient, ProjectScopesClient, ProjectScopeStepsClient, ProjectScopeStepTasksClient, ProjectScopeStepSubTasksClient, ReceiptClient, API_BASE_URL } from '../nswag/api-client';
import { routes } from './app.routes';
import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { ErrorInterceptor } from './core/interceptors/error.interceptor';
import { LoadingInterceptor } from './core/interceptors/loading.interceptor';
import { SuccessInterceptor } from './core/interceptors/success.interceptor';
import { AppTitleStrategy } from './core/services/app-title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    { provide: TitleStrategy, useExisting: AppTitleStrategy },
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
    provideTranslateService({
      fallbackLang: 'en',
      // A missing file fails the language load instead of switching to an empty language.
      loader: provideTranslateHttpLoader({ prefix: '/assets/i18n/', suffix: '.json', failOnError: true })
    })
  ]
};
