import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';

export const ErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  const messageService = inject(MessageService);

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 400 && error.error instanceof Blob) {
        // The generated clients ask for blobs, so the backend's message has to be read out first.
        error.error.text().then(parseBody, () => null)
          .then((body) => handleError(error, body, req, router, messageService));
      } else {
        handleError(error, error.error, req, router, messageService);
      }
      return throwError(() => error);
    })
  );
};

/** The login page shows its own errors inside the form, so a toast would repeat them. */
export function showsErrorsInPage(url: string): boolean {
  return /\/auth\/login(\?|$)/i.test(url);
}

function parseBody(text: string): { message?: string } | null {
  try { return JSON.parse(text); } catch { return null; }
}

function handleError(
  error: HttpErrorResponse,
  body: { message?: string } | null,
  req: any,
  router: Router,
  messageService: MessageService
): void {
  let errorMessage = 'An error occurred';

  if (error.error instanceof ErrorEvent) {
    // Client-side error
    errorMessage = `Error: ${error.error.message}`;
  } else {
    // Server-side error
    switch (error.status) {
      case 400:
        errorMessage = body?.message || 'Bad Request';
        break;
      case 401:
        // Token lifecycle (refresh / logout) is owned by AuthInterceptor.
        // By the time a 401 reaches here, a refresh has already failed.
        errorMessage = 'Your session has expired. Please login again.';
        break;
      case 403:
        errorMessage = 'Access Forbidden';
        break;
      case 404:
        errorMessage = 'Resource Not Found';
        break;
      case 500:
        errorMessage = 'Internal Server Error';
        break;
      default:
        errorMessage = error.error?.message || `Error Code: ${error.status}`;
    }
  }

  // Show error toast (skip if explicitly requested)
  if (!req.headers.has('X-Skip-Error-Toast') && !showsErrorsInPage(req.url)) {
    messageService.add({
      severity: 'error',
      summary: 'Error',
      detail: errorMessage,
      life: 5000
    });
  }
}
