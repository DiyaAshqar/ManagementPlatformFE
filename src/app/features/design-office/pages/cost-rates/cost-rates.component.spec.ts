import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject, of, throwError } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { CostRateApiService, HourlyCostRateDto } from '../../services/cost-rate-api.service';
import { CostRateForm, OfficeCostRatesComponent, costRateCommand, validateCostRate } from './cost-rates.component';

const RATES: HourlyCostRateDto[] = [
  { id: 2, rate: 5.5, effectiveFrom: new Date('2026-07-01'), createdDate: new Date('2026-06-25'), createdByName: 'Accountant', isCurrent: true },
  { id: 1, rate: 5, effectiveFrom: new Date('2026-01-01'), effectiveTo: new Date('2026-06-30'), createdDate: new Date('2025-12-28'), isCurrent: false },
];

interface Internals { patch(value: Partial<CostRateForm>): void; save(): void; form(): CostRateForm }

describe('OfficeCostRatesComponent', () => {
  let api: jasmine.SpyObj<CostRateApiService>;
  let fixture: ComponentFixture<OfficeCostRatesComponent>;

  beforeEach(() => {
    api = jasmine.createSpyObj<CostRateApiService>('CostRateApiService', ['history', 'create']);
    api.history.and.returnValue(of(RATES));
    TestBed.configureTestingModule({
      imports: [OfficeCostRatesComponent],
      providers: [provideNoopAnimations(), provideTranslateService(), { provide: CostRateApiService, useValue: api }],
    });
  });

  const render = async () => {
    fixture = TestBed.createComponent(OfficeCostRatesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const page = () => fixture.nativeElement as HTMLElement;
  const component = () => fixture.componentInstance as unknown as Internals;

  it('shows the current rate and the read-only history', async () => {
    await render();
    expect(page().querySelector('[data-field="current-rate"]')?.textContent).toContain('5.500');
    expect([...page().querySelectorAll('[data-rate]')].map((row) => row.getAttribute('data-rate'))).toEqual(['2', '1']);
    expect(page().querySelectorAll('[data-state="current"]').length).toBe(1);
    expect(page().querySelector('[data-rate="2"] [data-field="to"]')?.textContent).toContain('office.costRates.untilNow');
    expect(page().querySelectorAll('#rate-history button').length).toBe(0);
    expect(page().querySelector('#overhead')).toBeNull();
  });

  it('keeps the form when there is no rate yet', async () => {
    api.history.and.returnValue(of([]));
    await render();
    expect(page().querySelector('[data-state="no-rate"]')?.textContent).toContain('office.costRates.empty');
    expect(page().querySelector('#rate-form')).not.toBeNull();
  });

  it('offers a retry when the history does not load', async () => {
    api.history.and.returnValue(throwError(() => new Error('down')));
    await render();
    expect(page().querySelector('app-load-error')).not.toBeNull();
  });

  it('shows the phase 2 overhead layout only behind its flag', async () => {
    environment.features.overheadRate = true;
    try {
      await render();
      expect(page().querySelectorAll('#overhead .v').length).toBe(3);
      expect(page().querySelectorAll('#overhead input, #overhead button').length).toBe(0);
    } finally {
      environment.features.overheadRate = false;
    }
  });

  it('does not send an incomplete form', async () => {
    await render();
    component().patch({ rate: 0 });
    component().save();
    fixture.detectChanges();
    expect(api.create).not.toHaveBeenCalled();
    expect(page().querySelectorAll('#rate-form .field-error').length).toBe(2);
  });

  it('saves once, then clears the form and reloads', async () => {
    const answer = new Subject<HourlyCostRateDto>();
    api.create.and.returnValue(answer);
    await render();
    component().patch({ rate: 6.125, effectiveFrom: new Date(2027, 0, 1), note: ' x ' });
    component().save();
    component().save();
    fixture.detectChanges();
    expect(api.create).toHaveBeenCalledOnceWith({ rate: 6.125, effectiveFrom: new Date('2027-01-01T00:00:00Z'), note: 'x' });
    expect(page().querySelector<HTMLButtonElement>('[data-action="save-rate"] button')?.disabled).toBeTrue();
    answer.next(RATES[0]);
    answer.complete();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component().form().rate).toBeNull();
    expect(api.history).toHaveBeenCalledTimes(2);
  });

  it('shows the backend message on its field and keeps what was typed', async () => {
    api.create.and.returnValue(throwError(() => ({ status: 400, response: JSON.stringify({ errors: { EffectiveFrom: ['Taken.'] } }) })));
    await render();
    component().patch({ rate: 6, effectiveFrom: new Date(2026, 6, 1) });
    component().save();
    fixture.detectChanges();
    expect(page().querySelector('#rate-form .field-error')?.textContent).toContain('Taken.');
    expect(component().form().rate).toBe(6);
  });
});

describe('cost rate form', () => {
  it('needs a rate above 0 and a start date', () => {
    expect(Object.keys(validateCostRate({ rate: null, effectiveFrom: null, note: '' }))).toEqual(['rate', 'effectivefrom']);
    expect(validateCostRate({ rate: 0.001, effectiveFrom: new Date(), note: '' })).toEqual({});
  });

  it('leaves an empty note out', () => {
    expect(costRateCommand({ rate: 5, effectiveFrom: new Date(2026, 0, 1), note: '  ' }).note).toBeUndefined();
  });
});
