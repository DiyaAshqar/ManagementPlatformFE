import { Component, ElementRef, HostListener, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';

import { LookupType, QuotationPaymentTrigger, QuotationPricingMethod, QuotationTermType } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { QuotationApiService } from '../../services/quotation-api.service';
import { TemplateApiService } from '../../services/template-api.service';
import {
  DEFAULT_CURRENCY,
  EDITABLE_STATUSES,
  PaymentDraft,
  QuotationDraft,
  QuotationErrors,
  QuotationSection,
  ScopeDraft,
  ServerError,
  TermDraft,
  emptyDuty,
  emptyPayment,
  emptyQuotation,
  emptyScope,
  emptyStep,
  emptyTerm,
  errorSections,
  linkableSteps,
  paymentTotal,
  quotationTotals,
  readServerErrors,
  scopeFromTemplate,
  toCommand,
  toDraft,
  validate,
} from './quotation-draft';

const LIST_URL = '/office/quotes';

/** Quotation form (ICON-46): create, edit, or read a quotation that can no longer change. */
@Component({
  selector: 'app-office-quote-form',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, DatePickerModule, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, SelectButtonModule, SkeletonModule, TextareaModule, ToggleSwitchModule, LoadErrorComponent, StatusBadgeComponent,
    MoneyPipe,
  ],
  templateUrl: './quote-form.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './quote-form.component.scss',
})
export class OfficeQuoteFormComponent {
  private readonly api = inject(QuotationApiService);
  private readonly templatesApi = inject(TemplateApiService);
  private readonly lookups = inject(LookupService);
  private readonly confirm = inject(ConfirmService);
  private readonly translate = inject(TranslateService);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly routeId = inject(ActivatedRoute).snapshot.paramMap.get('id');

  protected readonly Trigger = QuotationPaymentTrigger;
  protected readonly Pricing = QuotationPricingMethod;
  protected readonly TermType = QuotationTermType;
  protected readonly triggerOptions = injectEnumOptions('quotationPaymentTrigger');
  protected readonly pricingOptions = injectEnumOptions('quotationPricingMethod');

  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  private readonly currencies = rxResource({ stream: () => this.lookups.get([LookupType.Currency]) });
  protected readonly templates = rxResource({ stream: () => this.templatesApi.list() });

  /** The form model is edited in place by the inputs; the getters below read it on every change detection. */
  protected draft: QuotationDraft | null = null;
  protected readonly loadFailed = signal(false);
  protected readonly notFound = signal(false);
  protected readonly saving = signal(false);
  protected readonly loadingTemplate = signal<number | null>(null);
  protected submitted = false;
  protected serverErrors: ServerError[] = [];
  /** The command as last loaded or saved, to tell whether anything changed. */
  private savedState = '';
  private leaving = false;

  constructor() {
    this.load();
  }

  protected get isNew(): boolean {
    return !this.routeId;
  }

  /** Only Draft and Changes requested quotations can change; others open read-only. */
  protected get locked(): boolean {
    const source = this.draft?.source;
    return !!source && !EDITABLE_STATUSES.includes(source.status);
  }

  protected get clientOptions(): { label: string; value: number }[] {
    return (resourceValue(this.clients) ?? []).filter((client) => client.id != null)
      .map((client) => ({ label: client.contactPerson?.trim() || `#${client.id}`, value: client.id! }));
  }

  protected get currencyOptions(): { label: string; value: string }[] {
    const names = (resourceValue(this.currencies)?.[LookupType.Currency] ?? []).map((currency) => currency.name).filter((name): name is string => !!name);
    const current = this.draft?.financial.currencyCode;
    return [...new Set([DEFAULT_CURRENCY, ...names, ...(current ? [current] : [])])].map((code) => ({ label: code, value: code }));
  }

  protected get templateOptions(): { label: string; value: number }[] {
    return (resourceValue(this.templates) ?? []).filter((template) => template.id != null)
      .map((template) => ({ label: template.title || `#${template.id}`, value: template.id! }));
  }

  /** The segmented control takes plain records. */
  protected readonly pricingChoices = computed<Record<string, unknown>[]>(() =>
    this.pricingOptions().map(({ label, value }) => ({ label, value })));

  protected get totals() {
    return quotationTotals(this.draft ?? emptyQuotation());
  }

  protected get paymentSum(): number {
    return this.draft ? paymentTotal(this.draft) : 0;
  }

  protected get stepOptions(): { label: string; value: number }[] {
    return this.draft ? linkableSteps(this.draft).map((step) => ({ label: step.label, value: step.key })) : [];
  }

  /** Errors stay hidden until the first save attempt, then update while typing. */
  protected get errors(): QuotationErrors | null {
    return this.draft && this.submitted ? validate(this.draft) : null;
  }

  protected serverErrorsOf(section: QuotationSection): string[] {
    return this.serverErrors.filter((error) => error.section === section).map((error) => error.message);
  }

  protected termsOf(type: QuotationTermType): TermDraft[] {
    return this.draft?.terms.filter((term) => term.type === type) ?? [];
  }

  protected paymentAmount(payment: PaymentDraft): number {
    return Math.round(this.totals.total * (payment.percentage ?? 0) * 10) / 1000;
  }

  // ─── Scopes ────────────────────────────────────────────────────────────────
  protected addScope(): void {
    this.draft!.scopes.push(emptyScope());
  }

  protected removeScope(scope: ScopeDraft): void {
    const draft = this.draft!;
    const removed = new Set(scope.steps.map((step) => step.key));
    draft.scopes = draft.scopes.filter((item) => item !== scope);
    draft.payments.forEach((payment) => { if (payment.stepKey != null && removed.has(payment.stepKey)) payment.stepKey = null; });
  }

  /** Replaces the scope's steps and office duties with the template's; they stay editable. */
  protected applyTemplate(scope: ScopeDraft, templateId: number | null): void {
    if (!templateId) return;
    this.loadingTemplate.set(scope.key);
    this.templatesApi.get(templateId).pipe(finalize(() => this.loadingTemplate.set(null))).subscribe({
      next: (template) => {
        const removed = new Set(scope.steps.map((step) => step.key));
        Object.assign(scope, scopeFromTemplate(scope, template));
        this.draft!.payments.forEach((payment) => { if (payment.stepKey != null && removed.has(payment.stepKey)) payment.stepKey = null; });
      },
      // Reported by the HTTP interceptors.
      error: () => undefined,
    });
  }

  protected addStep(scope: ScopeDraft): void {
    scope.steps.push(emptyStep());
  }

  protected removeStep(scope: ScopeDraft, key: number): void {
    scope.steps = scope.steps.filter((step) => step.key !== key);
    this.draft!.payments.forEach((payment) => { if (payment.stepKey === key) payment.stepKey = null; });
  }

  protected addDuty(scope: ScopeDraft): void {
    scope.duties.push(emptyDuty());
  }

  protected removeDuty(scope: ScopeDraft, key: number): void {
    scope.duties = scope.duties.filter((duty) => duty.key !== key);
  }

  // ─── Terms and payments ───────────────────────────────────────────────────
  protected addTerm(type: QuotationTermType): void {
    this.draft!.terms.push(emptyTerm(type));
  }

  protected removeTerm(term: TermDraft): void {
    this.draft!.terms = this.draft!.terms.filter((item) => item !== term);
  }

  /** Moves a term past its neighbour of the same type. */
  protected moveTerm(term: TermDraft, direction: -1 | 1): void {
    const terms = this.draft!.terms;
    const same = terms.filter((item) => item.type === term.type);
    const neighbour = same[same.indexOf(term) + direction];
    if (!neighbour) return;
    const a = terms.indexOf(term);
    const b = terms.indexOf(neighbour);
    [terms[a], terms[b]] = [terms[b], terms[a]];
  }

  protected addPayment(): void {
    this.draft!.payments.push(emptyPayment());
  }

  protected removePayment(payment: PaymentDraft): void {
    this.draft!.payments = this.draft!.payments.filter((item) => item !== payment);
  }

  protected movePayment(payment: PaymentDraft, direction: -1 | 1): void {
    const payments = this.draft!.payments;
    const from = payments.indexOf(payment);
    const to = from + direction;
    if (to < 0 || to >= payments.length) return;
    [payments[from], payments[to]] = [payments[to], payments[from]];
  }

  protected setTrigger(payment: PaymentDraft, trigger: QuotationPaymentTrigger): void {
    payment.trigger = trigger;
    if (trigger !== QuotationPaymentTrigger.StageCompletion) payment.stepKey = null;
  }

  // ─── Load and save ─────────────────────────────────────────────────────────
  protected load(): void {
    this.loadFailed.set(false);
    this.notFound.set(false);
    if (this.isNew) {
      this.setDraft(emptyQuotation());
      return;
    }
    const id = Number(this.routeId);
    if (!Number.isInteger(id) || id <= 0) {
      this.notFound.set(true);
      return;
    }
    this.draft = null;
    this.api.get(id).subscribe({
      next: (quotation) => this.setDraft(toDraft(quotation)),
      // The backend answers an unknown id with `succeeded: false`.
      error: (error: unknown) => (error instanceof ApiResponseError ? this.notFound : this.loadFailed).set(true),
    });
  }

  protected save(): void {
    const draft = this.draft;
    if (!draft || this.saving() || this.locked) return;
    this.submitted = true;
    this.serverErrors = [];
    const errors = validate(draft);
    if (errors) {
      this.scrollTo(errorSections(errors)[0]);
      return;
    }

    this.saving.set(true);
    const command = toCommand(draft);
    this.api.save(command).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.savedState = JSON.stringify(command.toJSON());
        // Create answers `true` without the new id, so a new quotation goes back to the list.
        if (this.isNew) {
          this.leaving = true;
          this.router.navigate([LIST_URL]);
        } else {
          this.load();
        }
      },
      // The toast comes from the HTTP interceptors; field errors are also shown in their section.
      error: (error: unknown) => {
        this.serverErrors = readServerErrors(error);
        if (this.serverErrors.length) this.scrollTo(this.serverErrors[0].section);
      },
    });
  }

  /** For the route's unsaved-changes guard. */
  async canLeave(): Promise<boolean> {
    if (this.leaving || !this.hasUnsavedChanges()) return true;
    return this.confirm.irreversible({
      title: this.translate.instant('office.quotationForm.leaveTitle'),
      message: this.translate.instant('office.quotationForm.leaveMessage'),
      acceptLabel: this.translate.instant('office.quotationForm.leave'),
    });
  }

  hasUnsavedChanges(): boolean {
    return !!this.draft && !this.locked && JSON.stringify(toCommand(this.draft).toJSON()) !== this.savedState;
  }

  @HostListener('window:beforeunload', ['$event'])
  protected warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.leaving && this.hasUnsavedChanges()) event.preventDefault();
  }

  private setDraft(draft: QuotationDraft): void {
    this.draft = draft;
    this.submitted = false;
    this.serverErrors = [];
    this.savedState = JSON.stringify(toCommand(draft).toJSON());
  }

  private scrollTo(section: QuotationSection | undefined): void {
    if (!section) return;
    // After the error messages have rendered.
    setTimeout(() => {
      const element = (this.host.nativeElement as HTMLElement).querySelector(`#quotation-${section}`);
      element?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
  }
}
