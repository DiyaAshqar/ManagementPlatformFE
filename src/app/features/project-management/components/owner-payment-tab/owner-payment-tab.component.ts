import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, OnInit, SimpleChanges, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslateModule, TranslateService } from '@ngx-translate/core';

import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TextareaModule } from 'primeng/textarea';
import { TooltipModule } from 'primeng/tooltip';
import { ConfirmationService } from 'primeng/api';

import { Project } from '../../models';
import {
  CreatePaymentFlowCommand,
  CurrencyClient,
  CurrencyDto,
  GetPaymentFlowDto,
  LookupClient,
  LookupType,
  PaymentFlowClient
} from '../../../../../nswag/api-client';
import { PrintService } from '../../../../shared';
import { buildReportDocument, escapeHtml } from '../../../../shared/utils/report-document.util';
import { getLookupData } from '../../../../shared/utils/lookup.util';
import { Permissions } from '../../../../core/auth/models/auth.models';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { HasPermissionDirective } from '../../../../core/auth/directives/has-permission.directive';
import { NumberInputComponent } from '../../../../shared/components/number-input/number-input.component';
import { formatAppNumber } from '../../../../shared/pipes/app-number.pipe';

interface SelectOption<T = number> {
  label: string;
  value: T;
}

@Component({
  selector: 'app-owner-payment-tab',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    TranslateModule,
    ButtonModule,
    CardModule,
    ConfirmDialogModule,
    DatePickerModule,
    InputTextModule,
    SelectModule,
    TableModule,
    TextareaModule,
    TooltipModule,
    HasPermissionDirective,
    NumberInputComponent,
  ],
  providers: [ConfirmationService, PaymentFlowClient, LookupClient, CurrencyClient],
  templateUrl: './owner-payment-tab.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./owner-payment-tab.component.scss'],
})
export class OwnerPaymentTabComponent implements OnInit, OnChanges {
  readonly permissions = Permissions;
  @Input() project: Project | null = null;

  createdAt = signal<Date>(new Date());
  amount = signal<number | null>(null);
  currencyId = signal<number | null>(null);
  paymentMethodId = signal<number | null>(null);
  referenceNumber = signal<string>('');
  notes = signal<string>('');
  submitted = signal<boolean>(false);
  isLoadingRecords = signal<boolean>(false);
  isSaving = signal<boolean>(false);
  editingPaymentId = signal<number | null>(null);
  deletingPaymentId = signal<number | null>(null);
  records = signal<GetPaymentFlowDto[]>([]);

  currencies: SelectOption[] = [];
  private currencyMap: Record<number, string> = {};

  paymentTypes: SelectOption[] = [];
  private paymentMethodMap: Record<number, string> = {};

  isReferenceDisabled = computed(() => this.isCashPayment(this.paymentMethodId()));
  totalPaid = computed(() => this.records().reduce((sum, record) => sum + (record.cash ?? 0), 0));

  constructor(
    private confirmationService: ConfirmationService,
    private translate: TranslateService,
    private paymentFlowClient: PaymentFlowClient,
    private lookupClient: LookupClient,
    private currencyClient: CurrencyClient,
    private printService: PrintService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.loadLookups();
    this.loadCurrencies();
    this.loadPayments();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['project'] && !changes['project'].isFirstChange()) {
      this.loadPayments();
    }
  }

  onPaymentTypeChange(value: number): void {
    this.paymentMethodId.set(value);
    if (this.isCashPayment(value)) {
      this.referenceNumber.set('');
    }
  }

  loadPayments(): void {
    const projectId = this.projectId;
    if (!projectId) {
      this.records.set([]);
      return;
    }

    this.isLoadingRecords.set(true);
    this.paymentFlowClient.getByProjectId(projectId, 1, 100, undefined).subscribe({
      next: (response) => {
        const rows = response.succeeded && response.data?.data ? response.data.data : [];
        this.records.set(rows.sort((a, b) => this.dateTime(b.createdAt) - this.dateTime(a.createdAt)));
        this.isLoadingRecords.set(false);
      },
      error: () => {
        this.records.set([]);
        this.isLoadingRecords.set(false);
      },
    });
  }

  savePayment(): void {
    const editing = this.editingPaymentId() != null;
    if (editing ? !this.canEdit() : !this.canCreate()) return;
    this.submitted.set(true);

    const projectId = this.projectId;
    if (!projectId || !this.createdAt() || !this.amount() || this.amount()! <= 0 || !this.currencyId() || !this.paymentMethodId()) {
      return;
    }

    const command = new CreatePaymentFlowCommand({
      id: this.editingPaymentId() ?? undefined,
      cash: this.amount()!,
      projectId,
      paymentMethodId: this.paymentMethodId()!,
      currencyId: this.currencyId()!,
      notes: this.buildNotes(),
      createdAt: this.createdAt(),
    });

    this.isSaving.set(true);
    this.paymentFlowClient.createOrUpdate(command).subscribe({
      next: (response) => {
        this.isSaving.set(false);
        if (response.succeeded) {
          this.resetForm();
          this.loadPayments();
        }
      },
      error: () => {
        this.isSaving.set(false);
      },
    });
  }

  deletePayment(record: GetPaymentFlowDto): void {
    if (!this.canDelete() || !record.id) {
      return;
    }

    this.confirmationService.confirmDelete({
      message: this.t('ownerPaymentEntry.messages.confirmDelete', 'Are you sure you want to delete this owner payment?'),
      header: this.t('ownerPaymentEntry.messages.confirmDeleteHeader', 'Delete Owner Payment'),
      acceptButtonProps: { label: this.translate.instant('common.delete') },
      rejectButtonProps: { severity: 'secondary', outlined: true, label: this.translate.instant('common.cancel') },
      accept: () => {
        this.deletingPaymentId.set(record.id!);
        this.paymentFlowClient.delete(record.id).subscribe({
          next: (response) => {
            this.deletingPaymentId.set(null);
            if (response.succeeded) {
              this.loadPayments();
            }
          },
          error: () => {
            this.deletingPaymentId.set(null);
          },
        });
      },
      reject: () => {
        if (this.deletingPaymentId() === record.id) {
          this.deletingPaymentId.set(null);
        }
      },
    });
  }

  editPayment(record: GetPaymentFlowDto): void {
    if (!this.canEdit() || !record.id) {
      return;
    }

    this.editingPaymentId.set(record.id);
    this.submitted.set(false);
    this.createdAt.set(record.createdAt ? new Date(record.createdAt) : new Date());
    this.amount.set(record.cash ?? null);
    this.currencyId.set(record.currencyId ?? null);
    this.paymentMethodId.set(record.paymentMethodId ?? null);
    this.referenceNumber.set(this.getReferenceNumber(record) !== '-' ? this.getReferenceNumber(record) : '');
    this.notes.set(this.getNotesText(record));
  }

  resetForm(): void {
    this.submitted.set(false);
    this.editingPaymentId.set(null);
    this.createdAt.set(new Date());
    this.amount.set(null);
    this.currencyId.set(null);
    this.paymentMethodId.set(null);
    this.setDefaultCurrency();
    this.setDefaultPaymentMethod();
    this.referenceNumber.set('');
    this.notes.set('');
  }

  canCreate(): boolean {
    return this.authService.hasPermission(Permissions.OwnerPayments.Create);
  }

  canEdit(): boolean {
    return this.authService.hasPermission(Permissions.OwnerPayments.Edit);
  }

  canDelete(): boolean {
    return this.authService.hasPermission(Permissions.OwnerPayments.Delete);
  }

  getPaymentTypeLabel(value?: number): string {
    if (value == null) return '-';
    return this.paymentMethodMap[value] ?? '-';
  }

  getCurrencyLabel(value?: number): string {
    if (value == null) return this.selectedCurrencyLabel;
    return this.currencyMap[value] ?? 'JOD';
  }

  getReferenceNumber(record: GetPaymentFlowDto): string {
    const referenceMatch = record.notes?.match(/(?:^|\n)Reference Number:\s*(.+)(?:\n|$)/i);
    return referenceMatch?.[1]?.trim() || '-';
  }

  formatAmount(value: number | undefined, currency: string = this.selectedCurrencyLabel): string {
    return `${formatAppNumber(value ?? 0)} ${currency}`;
  }

  isDeleting(record: GetPaymentFlowDto): boolean {
    return record.id != null && this.deletingPaymentId() === record.id;
  }

  isEditing(record: GetPaymentFlowDto): boolean {
    return record.id != null && this.editingPaymentId() === record.id;
  }

  printReceipt(record: GetPaymentFlowDto): void {
    const referenceNumber = this.getReferenceNumber(record);
    const notes = this.getNotesText(record);
    const currency = record.currencyAbb || record.currencyName || this.getCurrencyLabel(record.currencyId);
    const paymentMethod = record.paymentMethodName || this.getPaymentTypeLabel(record.paymentMethodId);
    const clientName = this.project?.clientName || this.project?.name || '';
    const projectName = record.projectName || this.project?.name || '';
    const date = record.createdAt
      ? new Date(record.createdAt).toLocaleDateString('ar-JO', { year: 'numeric', month: 'long', day: 'numeric' })
      : '';
    const dateEn = record.createdAt
      ? new Date(record.createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : '';
    const amount = formatAppNumber(record.cash ?? 0) ?? '0';

    this.printService.openAndPrint(this.buildReceiptHtml({
      receiptNo: record.id ?? 0,
      clientName,
      amount,
      currency,
      date,
      dateEn,
      paymentMethod,
      referenceNumber: referenceNumber !== '-' ? referenceNumber : '',
      projectName,
      notes,
    }));
  }

  private buildReceiptHtml(opts: {
    receiptNo: number;
    clientName: string;
    amount: string;
    currency: string;
    date: string;
    dateEn: string;
    paymentMethod: string;
    referenceNumber: string;
    projectName: string;
    notes: string;
  }): string {
    const { receiptNo, clientName, amount, currency, date, dateEn, paymentMethod, referenceNumber, projectName, notes } = opts;
    const companyLogoUrl = '/assets/logo/LOGO%20Iconic%201.png';
    const companyPhone = '0790809555';
    const companyEmail = 'Info@iconic-co.com';
    const formattedReceiptNo = String(receiptNo).padStart(3, '0');

    const refRow = referenceNumber ? `
        <tr>
          <td class="label">رقم المرجع</td>
          <td class="label-en">Reference No.</td>
          <td class="value">${escapeHtml(referenceNumber)}</td>
        </tr>` : '';

    const notesRow = notes ? `
        <tr>
          <td class="label">ملاحظات</td>
          <td class="label-en">Notes</td>
          <td class="value notes-value">${escapeHtml(notes)}</td>
        </tr>` : '';

    return buildReportDocument({
      title: `سند قبض ${formattedReceiptNo}`,
      language: 'ar',
      styles: `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: var(--font-family-ar);
      background: var(--report-table-stripe);
      display: flex;
      justify-content: center;
      padding: 2rem;
      min-height: 100vh;
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
    @page { size: A4 portrait; margin: 0; }
    @media print {
      html, body {
        background: var(--report-paper);
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: 100%;
      }
      .receipt {
        width: 100%;
        min-height: 100vh;
        border-radius: 0;
        box-shadow: none;
      }
    }
    .receipt {
      background: var(--report-paper);
      width: 680px;
      border-radius: 12px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.12);
      overflow: hidden;
    }
    .brand-header {
      padding: 1.2rem 2rem 1rem;
      display: flex;
      justify-content: flex-start;
      align-items: center;
      border-bottom: 1px solid var(--report-border);
      direction: ltr;
    }
    .brand-logo {
      width: 230px;
      max-width: 45%;
      height: auto;
      object-fit: contain;
      display: block;
    }
    .footer-contact {
      border-top: 1px solid var(--report-border);
      margin-top: 1.25rem;
      padding-top: 0.85rem;
      min-width: 230px;
      color: var(--report-heading);
      font-family: var(--font-family-en);
      direction: ltr;
      font-size: 0.85rem;
      line-height: 1.7;
      display: flex;
      justify-content: center;
      gap: 1.5rem;
      flex-wrap: wrap;
    }
    .contact-row {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      white-space: nowrap;
    }
    .contact-label {
      color: var(--report-muted);
      font-weight: 600;
    }
    .receipt-header {
      background: linear-gradient(135deg, var(--report-accent-surface) 0%, var(--brand-100) 100%);
      color: var(--report-heading);
      padding: 1.5rem 2rem;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .header-title h1 { font-size: 1.7rem; font-weight: 800; }
    .header-title h2 {
      font-family: var(--font-family-en);
      font-size: 0.9rem;
      font-weight: 400;
      opacity: 0.8;
      margin-top: 3px;
    }
    .receipt-no {
      text-align: left;
      background: rgba(255,255,255,0.62);
      border-radius: 8px;
      border: 1px solid rgba(15,23,42,0.12);
      padding: 0.6rem 1rem;
    }
    .receipt-no .no-label { font-size: 0.7rem; color: var(--report-secondary); display: block; }
    .receipt-no strong { font-size: 1.25rem; font-family: var(--font-family-en); }
    .receipt-body { padding: 2rem; }
    .received-from {
      background: var(--report-table-stripe);
      border: 1px solid var(--brand-100);
      border-radius: 8px;
      padding: 1rem 1.25rem;
      margin-bottom: 1.25rem;
    }
    .received-from .from-label { font-size: 0.8rem; color: var(--report-muted); margin-bottom: 0.3rem; }
    .received-from .from-name { font-size: 1.2rem; font-weight: 700; color: var(--report-text); }
    .amount-banner {
      background: linear-gradient(135deg, color-mix(in srgb, var(--success-color) 8%, var(--report-paper)) 0%, color-mix(in srgb, var(--success-color) 16%, var(--report-paper)) 100%);
      border: 1px solid color-mix(in srgb, var(--success-color) 55%, var(--report-paper));
      border-radius: 8px;
      padding: 1.1rem 1.5rem;
      margin-bottom: 1.5rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .amount-banner .amount-label { font-size: 0.85rem; color: var(--color-success-strong); }
    .amount-banner .amount-value {
      font-size: 1.7rem;
      font-weight: 800;
      color: var(--color-success-strong);
      font-family: var(--font-family-en);
      direction: ltr;
    }
    .details-table { width: 100%; border-collapse: collapse; }
    .details-table td { border: 0; }
    .details-table tr { border-bottom: 1px solid var(--report-table-header); }
    .details-table tr:last-child { border-bottom: none; }
    .details-table td { padding: 0.65rem 0.25rem; vertical-align: middle; }
    .details-table .label {
      font-size: 0.9rem;
      font-weight: 600;
      color: var(--report-secondary);
      width: 120px;
      white-space: nowrap;
    }
    .details-table .label-en {
      font-size: 0.75rem;
      color: var(--report-subtle);
      font-family: var(--font-family-en);
      width: 110px;
      white-space: nowrap;
    }
    .details-table .value { font-size: 0.95rem; color: var(--report-heading); font-weight: 500; }
    .details-table .notes-value { font-size: 0.9rem; color: var(--report-secondary); white-space: pre-wrap; }
    .receipt-footer {
      border-top: 2px dashed var(--report-border);
      padding: 1.5rem 2rem;
    }
    .signature-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1rem;
    }
    .signature { flex: 1; text-align: center; }
    .signature .sig-ar { font-size: 0.9rem; font-weight: 600; color: var(--report-secondary); }
    .signature .sig-en {
      font-size: 0.75rem;
      color: var(--report-subtle);
      font-family: var(--font-family-en);
      margin-bottom: 2.5rem;
    }
    .signature .sig-line { border-bottom: 1.5px solid var(--report-subtle); }
      `,
      body: `
  <div class="receipt">
    <div class="brand-header">
      <img class="brand-logo" src="${escapeHtml(companyLogoUrl)}" alt="ICONIC for Engineering Consultants" />
    </div>

    <div class="receipt-header">
      <div class="header-title">
        <h1>سند قبض</h1>
        <h2>Payment Receipt</h2>
      </div>
      <div class="receipt-no">
        <span class="no-label">رقم السند | Receipt No.</span>
        <strong>${escapeHtml(formattedReceiptNo)}</strong>
      </div>
    </div>

    <div class="receipt-body">
      <div class="received-from">
        <div class="from-label">وصلني من السيد / السيدة &nbsp;|&nbsp; Received from</div>
        <div class="from-name">${escapeHtml(clientName || '—')}</div>
      </div>

      <div class="amount-banner">
        <span class="amount-label">مبلغ وقدره &nbsp;|&nbsp; Amount</span>
        <span class="amount-value">${escapeHtml(amount)} ${escapeHtml(currency)}</span>
      </div>

      <table class="details-table">
        <tr>
          <td class="label">بتاريخ</td>
          <td class="label-en">Date</td>
          <td class="value">${escapeHtml(date)} &nbsp;|&nbsp; <span lang="en">${escapeHtml(dateEn)}</span></td>
        </tr>
        <tr>
          <td class="label">طريقة الدفع</td>
          <td class="label-en">Payment Method</td>
          <td class="value">${escapeHtml(paymentMethod)}</td>
        </tr>
        <tr>
          <td class="label">المشروع</td>
          <td class="label-en">Project</td>
          <td class="value">${escapeHtml(projectName || '—')}</td>
        </tr>${refRow}${notesRow}
      </table>
    </div>

    <div class="receipt-footer">
      <div class="signature-row">
        <div class="signature">
          <div class="sig-ar">توقيع المستلم</div>
          <div class="sig-en">Receiver's Signature</div>
          <div class="sig-line"></div>
        </div>
        <div class="signature">
          <div class="sig-ar">توقيع المُسدِّد</div>
          <div class="sig-en">Payer's Signature</div>
          <div class="sig-line"></div>
        </div>
      </div>
      <div class="footer-contact">
        <div class="contact-row"><span class="contact-label">Phone:</span><strong>${escapeHtml(companyPhone)}</strong></div>
        <div class="contact-row"><span class="contact-label">Email:</span><strong>${escapeHtml(companyEmail)}</strong></div>
      </div>
    </div>
  </div>
      `,
    });
  }

  private loadLookups(): void {
    this.lookupClient.getAllLookups([LookupType.PaymentMethod]).subscribe({
      next: (response) => {
        const data = response.data as Record<string, { id: number; name: string }[]> | undefined;
        const paymentMethods = getLookupData(data, LookupType.PaymentMethod) ?? [];
        this.paymentTypes = paymentMethods.map((method) => ({ label: method.name, value: method.id }));
        this.paymentMethodMap = Object.fromEntries(this.paymentTypes.map((option) => [option.value, option.label]));
        this.setDefaultPaymentMethod();
      },
      error: () => {
        this.paymentTypes = [];
        this.paymentMethodMap = {};
      },
    });
  }

  private loadCurrencies(): void {
    this.currencyClient.getAll(1, 100, undefined).subscribe({
      next: (response) => {
        const currencies = response.succeeded && response.data?.data ? response.data.data : [];
        this.currencies = currencies
          .filter((currency): currency is CurrencyDto & { id: number } => currency.id != null)
          .map((currency) => ({
            label: currency.abb || currency.name || `${currency.id}`,
            value: currency.id,
          }));
        this.currencyMap = Object.fromEntries(this.currencies.map((option) => [option.value, option.label]));
        this.setDefaultCurrency();
      },
      error: () => {
        this.currencies = [];
        this.currencyMap = {};
      },
    });
  }

  private buildNotes(): string | undefined {
    const reference = this.referenceNumber().trim();
    const noteText = this.notes().trim();
    const noteParts = [
      reference ? `Reference Number: ${reference}` : '',
      noteText,
    ].filter(Boolean);

    return noteParts.length ? noteParts.join('\n') : undefined;
  }

  private getNotesText(record: GetPaymentFlowDto): string {
    return record.notes?.replace(/(?:^|\n)Reference Number:\s*.+(?:\n|$)/gi, '').trim() || '';
  }

  private setDefaultPaymentMethod(): void {
    if (this.paymentMethodId() || !this.paymentTypes.length) {
      return;
    }

    const cashOption = this.paymentTypes.find((option) => option.label.toLowerCase().includes('cash'));
    this.paymentMethodId.set(cashOption?.value ?? this.paymentTypes[0].value);
  }

  private setDefaultCurrency(): void {
    if (this.currencyId() || !this.currencies.length) {
      return;
    }

    const jodOption = this.currencies.find((option) => option.label.toLowerCase() === 'jod');
    this.currencyId.set(jodOption?.value ?? this.currencies[0].value);
  }

  private isCashPayment(value?: number | null): boolean {
    if (value == null) {
      return false;
    }

    return (this.paymentMethodMap[value] ?? '').toLowerCase().includes('cash');
  }

  private dateTime(date?: Date): number {
    return date ? new Date(date).getTime() : 0;
  }

  private get selectedCurrencyLabel(): string {
    const selectedCurrencyId = this.currencyId();
    return selectedCurrencyId ? this.currencyMap[selectedCurrencyId] ?? 'JOD' : 'JOD';
  }

  private get projectId(): number | null {
    const id = Number(this.project?.id);
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private t(key: string, fallback: string): string {
    const value = this.translate.instant(key);
    return value && value !== key ? value : fallback;
  }
}
