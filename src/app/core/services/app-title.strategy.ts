import { Injectable, Injector, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

export const APP_NAME = 'ICONIC';

/** Browser tab title "ICONIC – Quotations": a route's `title` is a translation key, and its child routes inherit it. */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly injector = inject(Injector);
  private translate: TranslateService | undefined;
  private key: string | undefined;

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.key = this.buildTitle(snapshot);
    this.show(this.translate ??= this.connect());
  }

  /** Read on the first page, not in the constructor: the texts load through HTTP, whose interceptors need the router. */
  private connect(): TranslateService {
    const translate = this.injector.get(TranslateService);
    // Also covers the first load, when the texts arrive after the first page.
    translate.onLangChange.subscribe(() => this.show(translate));
    return translate;
  }

  private show(translate: TranslateService): void {
    const label = this.key ? translate.instant(this.key) : '';
    this.title.setTitle(label && label !== this.key ? `${APP_NAME} – ${label}` : APP_NAME);
  }
}
