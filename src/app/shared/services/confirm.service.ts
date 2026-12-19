import { Injectable, inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ConfirmationService } from 'primeng/api';

export interface ConfirmRequest {
  /** Already translated texts. */
  title: string;
  message: string;
  acceptLabel?: string;
}

/**
 * Promise-based confirmation for delete / irreversible actions, shown by the
 * dialog that the main layout already hosts:
 * `if (await this.confirm.delete(quotation.title)) { … }`
 */
@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly confirmation = inject(ConfirmationService);
  private readonly translate = inject(TranslateService);

  delete(itemName: string): Promise<boolean> {
    return this.irreversible({
      title: this.translate.instant('business.confirm.deleteTitle'),
      message: this.translate.instant('business.confirm.deleteMessage', { name: itemName }),
      acceptLabel: this.translate.instant('common.delete'),
    });
  }

  irreversible({ title, message, acceptLabel }: ConfirmRequest): Promise<boolean> {
    return new Promise((resolve) => {
      this.confirmation.confirmDelete({
        header: title,
        message,
        acceptLabel: acceptLabel ?? this.translate.instant('common.confirm'),
        rejectLabel: this.translate.instant('common.cancel'),
        accept: () => resolve(true),
        reject: () => resolve(false),
      });
    });
  }
}
