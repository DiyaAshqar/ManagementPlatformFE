import { Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { MessageService } from 'primeng/api';
import { Observable, finalize } from 'rxjs';

import { FileResponse } from '../../../nswag/api-client';

const REVOKE_DELAY_MS = 60_000;

/**
 * Downloads or previews PDFs returned by the API.
 *
 *   pdf.download('claim-5', claimsClient.getPdf(5), claim.number);
 *   <p-button [loading]="pdf.isBusy('claim-5')" … />
 *
 * HTTP failures (e.g. 404) are already reported by ErrorInterceptor; this only
 * adds a toast when the server answers with something that is not a PDF.
 */
@Injectable({ providedIn: 'root' })
export class PdfService {
  private readonly messages = inject(MessageService);
  private readonly translate = inject(TranslateService);
  private readonly busyKeys = signal<ReadonlySet<string>>(new Set());

  isBusy(key: string): boolean {
    return this.busyKeys().has(key);
  }

  /** `name` is used when the server does not send (or CORS hides) a file name. */
  download(key: string, request: Observable<FileResponse>, name: string): void {
    this.load(key, request, (file) => this.save(file, name));
  }

  /** Opens the PDF in a new tab. Must be called directly from the click, or the browser blocks the tab. */
  open(key: string, request: Observable<FileResponse>, name: string): void {
    if (this.isBusy(key)) return;
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    this.load(
      key,
      request,
      (file) => {
        if (!tab || tab.closed) {
          this.save(file, name);
          return;
        }
        tab.location.href = this.temporaryUrl(file.data);
      },
      () => tab?.close(),
    );
  }

  private load(key: string, request: Observable<FileResponse>, done: (file: FileResponse) => void, failed?: () => void): void {
    if (this.isBusy(key)) return;
    this.setBusy(key, true);
    request.pipe(finalize(() => this.setBusy(key, false))).subscribe({
      next: (file) => {
        if (file?.data?.size && file.data.type.includes('pdf')) {
          done(file);
          return;
        }
        failed?.();
        this.messages.add({
          severity: 'error',
          summary: this.translate.instant('common.error'),
          detail: this.translate.instant('business.pdfUnavailable'),
          life: 5000,
        });
      },
      error: () => failed?.(),
    });
  }

  private save(file: FileResponse, name: string): void {
    const link = document.createElement('a');
    link.href = this.temporaryUrl(file.data);
    link.download = file.fileName || (/\.pdf$/i.test(name) ? name : `${name}.pdf`);
    link.click();
  }

  private temporaryUrl(blob: Blob): string {
    const url = URL.createObjectURL(blob);
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
    return url;
  }

  private setBusy(key: string, busy: boolean): void {
    this.busyKeys.update((keys) => {
      const next = new Set(keys);
      if (busy) next.add(key);
      else next.delete(key);
      return next;
    });
  }
}
