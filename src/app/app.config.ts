import { DatePipe } from '@angular/common';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, importProvidersFrom, provideZoneChangeDetection } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { definePreset } from '@primeng/themes';
import Aura from '@primeng/themes/aura';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { DialogService } from 'primeng/dynamicdialog';

import { environment } from '../environments/environment';
import { AdvancesClient, AgreementClient, AttachmentClient, AuthClient, LookupClient, ProjectClient, ReportClient, TaskClient, SubTaskClient, ConstructorClient, SupplierClient, ExpenseClient, CurrencyClient, MaterialClient, MaterialCategoryClient, MaterialSubCategoryClient, UsersClient, FeaturesClient, PermissionsClient, RolesClient, ProjectWirClient, WirChecklistItemClient, ProjectStageClient, API_BASE_URL } from '../nswag/api-client';
import { routes } from './app.routes';
import { AuthInterceptor } from './core/interceptors/auth.interceptor';
import { ErrorInterceptor } from './core/interceptors/error.interceptor';
import { LoadingInterceptor } from './core/interceptors/loading.interceptor';
import { SuccessInterceptor } from './core/interceptors/success.interceptor';

// Factory function for TranslateHttpLoader
export function createTranslateLoader(http: HttpClient) {
  return new TranslateHttpLoader(http, '/assets/i18n/', '.json');
}

const brandPalette = {
  50: 'var(--brand-50)',
  100: 'var(--brand-100)',
  200: 'var(--brand-200)',
  300: 'var(--brand-300)',
  400: 'var(--brand-400)',
  500: 'var(--brand-500)',
  600: 'var(--brand-600)',
  700: 'var(--brand-700)',
  800: 'var(--brand-800)',
  900: 'var(--brand-900)',
  950: 'var(--brand-950)'
};

const AppPreset = definePreset(Aura, {
  primitive: {
    blue: brandPalette,
    green: { 500: 'var(--success-color)' },
    amber: { 500: 'var(--warning-color)' },
    red: { 500: 'var(--danger-color)' }
  },
  semantic: {
    primary: brandPalette,
    colorScheme: {
      light: {
        surface: {
          0: 'var(--surface-card)',
          50: 'var(--surface-ground)',
          100: 'var(--surface-hover)',
          200: 'var(--surface-border)'
        },
        text: {
          color: 'var(--text-color)',
          mutedColor: 'var(--text-color-secondary)'
        }
      },
      dark: {
        surface: {
          700: 'var(--surface-hover)',
          800: 'var(--surface-border)',
          900: 'var(--surface-card)',
          950: 'var(--surface-ground)'
        },
        text: {
          color: 'var(--text-color)',
          mutedColor: 'var(--text-color-secondary)'
        }
      }
    }
  }
});

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(
      withInterceptors([
        ErrorInterceptor,
        SuccessInterceptor,
        LoadingInterceptor,
        AuthInterceptor
      ])
    ),
    provideAnimationsAsync(),
    providePrimeNG({
      theme: {
        preset: AppPreset,
        options: {
          darkModeSelector: '.dark-theme',
          cssLayer: false
        }
      }
    }),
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
