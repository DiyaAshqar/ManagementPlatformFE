import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

export interface ToastMessage {
  severity?: string;
  summary?: string;
  detail?: string;
  life?: number;
  sticky?: boolean;
  key?: string;
}

@Injectable({ providedIn: 'root' })
export class MessageService {
  private readonly messages = new Subject<ToastMessage[]>();
  private readonly clears = new Subject<string | undefined>();
  readonly messages$ = this.messages.asObservable();
  readonly clears$ = this.clears.asObservable();

  add(message: ToastMessage): void { this.messages.next([message]); }
  addAll(messages: ToastMessage[]): void { this.messages.next(messages); }
  clear(key?: string): void { this.clears.next(key); }
}

interface ConfirmButton {
  label?: string;
  severity?: string;
  outlined?: boolean;
  icon?: string;
}

export interface Confirmation {
  header?: string;
  message?: string;
  icon?: string;
  key?: string;
  accept?: () => void;
  reject?: () => void;
  acceptLabel?: string;
  rejectLabel?: string;
  acceptVisible?: boolean;
  rejectVisible?: boolean;
  acceptButtonStyleClass?: string;
  rejectButtonStyleClass?: string;
  acceptButtonProps?: ConfirmButton;
  rejectButtonProps?: ConfirmButton;
}

@Injectable({ providedIn: 'root' })
export class ConfirmationService {
  private readonly requests = new Subject<Confirmation | null>();
  readonly requests$ = this.requests.asObservable();

  confirm(confirmation: Confirmation): this {
    this.requests.next(confirmation);
    return this;
  }
  confirmDelete(confirmation: Confirmation): this {
    return this.confirm({
      icon: 'pi pi-exclamation-triangle',
      ...confirmation,
      acceptButtonProps: { ...confirmation.acceptButtonProps, severity: 'danger' },
    });
  }
  close(): void { this.requests.next(null); }
}

export interface MenuItem {
  label?: string;
  icon?: string;
  separator?: boolean;
  disabled?: boolean;
  visible?: boolean;
  routerLink?: string | any[];
  command?: (event: { originalEvent: Event; item: MenuItem }) => void;
  items?: MenuItem[];
}
