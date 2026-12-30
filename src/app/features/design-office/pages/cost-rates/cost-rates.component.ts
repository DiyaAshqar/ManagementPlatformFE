import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { finalize } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { readErrorMessage, readFieldErrors } from '../../../../shared/utils/api-response.util';
import { CostRateApiService, CreateHourlyCostRateCommand, HourlyCostRateDto } from '../../services/cost-rate-api.service';
import { toUtcDay } from '../quote-form/quotation-draft';

export interface CostRateForm {
  rate: number | null;
  effectiveFrom: Date | null;
  note: string;
}

export type FieldErrors = Record<string, string[]>;

export const NOTE_MAX = 250;

const emptyForm = (): CostRateForm => ({ rate: null, effectiveFrom: null, note: '' });

export function validateCostRate(form: CostRateForm): FieldErrors {
  const errors: FieldErrors = {};
  if (form.rate == null || form.rate <= 0) errors['rate'] = ['office.costRates.errors.rate'];
  if (!form.effectiveFrom) errors['effectivefrom'] = ['office.costRates.errors.effectiveFrom'];
  return errors;
}

export function costRateCommand(form: CostRateForm): CreateHourlyCostRateCommand {
  return { rate: form.rate!, effectiveFrom: toUtcDay(form.effectiveFrom)!, note: form.note.trim() || undefined };
}

/** Hourly cost settings (ICON-64): the current rate, a new rate, and the history. */
@Component({
  selector: 'app-office-cost-rates',
  standalone: true,
  imports: [
    FormsModule, TranslatePipe, ButtonModule, DatePickerModule, InputNumberModule, InputTextModule, SkeletonModule, TableModule, TagModule,
    LoadErrorComponent, BusinessDatePipe, MoneyPipe,
  ],
  templateUrl: './cost-rates.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './cost-rates.component.scss',
})
export class OfficeCostRatesComponent {
  private readonly api = inject(CostRateApiService);

  protected readonly noteMax = NOTE_MAX;
  /** Phase 2 (ICON-71): the layout only, without data. */
  protected readonly showOverhead = environment.features.overheadRate;

  private readonly history = rxResource({ stream: () => this.api.history() });
  protected readonly rates = computed(() => this.history.hasValue() ? this.history.value() : []);
  /** The history says which rate applies today, so `/current` (a 404 when there is none) is not needed. */
  protected readonly current = computed(() => this.rates().find((rate) => rate.isCurrent) ?? null);
  protected readonly loading = computed(() => this.history.isLoading());
  protected readonly loaded = computed(() => this.history.hasValue());
  protected readonly failed = computed(() => !!this.history.error());

  protected readonly form = signal<CostRateForm>(emptyForm());
  protected readonly errors = signal<FieldErrors>({});
  protected readonly message = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected isUpcoming(rate: HourlyCostRateDto): boolean {
    return rate.effectiveFrom.getTime() > toUtcDay(new Date())!.getTime();
  }

  protected fieldErrors(field: string): string[] {
    return this.errors()[field] ?? [];
  }

  protected patch(patch: Partial<CostRateForm>): void {
    this.form.set({ ...this.form(), ...patch });
    const changed = Object.keys(patch).map((key) => key.toLowerCase());
    this.errors.set(Object.fromEntries(Object.entries(this.errors()).filter(([field]) => !changed.includes(field))));
    this.message.set(null);
  }

  protected reload(): void {
    this.history.reload();
  }

  protected save(): void {
    if (this.saving()) return;
    const form = this.form();
    const errors = validateCostRate(form);
    this.errors.set(errors);
    this.message.set(null);
    if (Object.keys(errors).length) return;
    this.saving.set(true);
    this.api.create(costRateCommand(form)).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.form.set(emptyForm());
        this.reload();
      },
      error: (error) => {
        this.errors.set(readFieldErrors(error));
        this.message.set(readErrorMessage(error));
      },
    });
  }
}
