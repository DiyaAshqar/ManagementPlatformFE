import { Component, DestroyRef, inject, input, OnInit, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslateModule } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { SelectModule } from 'primeng/select';
import { finalize, Observable } from 'rxjs';

import { ReportOption } from './report-options';

@Component({
  selector: 'app-report-directory-select',
  imports: [FormsModule, TranslateModule, ButtonModule, SelectModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <label class="block text-sm font-semibold mb-2" [for]="selectId()">{{ labelKey() | translate }}</label>
    <p-select
      [inputId]="selectId()"
      [ngModel]="selectedId()"
      (ngModelChange)="select($event)"
      [options]="options()"
      optionLabel="label"
      optionValue="value"
      [filter]="true"
      [showClear]="true"
      [loading]="loading()"
      [disabled]="!options().length"
      [placeholder]="placeholderKey() | translate"
      styleClass="w-full">
    </p-select>
    @if (loadError()) {
      <p class="text-red-500 mb-0" role="alert">{{ loadErrorKey() | translate }}</p>
      <p-button [label]="'projectReport.stageReport.retry' | translate" [text]="true" (onClick)="load()"></p-button>
    } @else if (!loading() && !options().length) {
      <p class="text-color-secondary mb-0">{{ emptyKey() | translate }}</p>
    }
  `,
})
export class ReportDirectorySelectComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);

  readonly selectId = input.required<string>();
  readonly labelKey = input.required<string>();
  readonly placeholderKey = input.required<string>();
  readonly loadErrorKey = input.required<string>();
  readonly emptyKey = input.required<string>();
  readonly loadOptions = input.required<() => Observable<ReportOption[]>>();
  readonly selectionChange = output<ReportOption | null>();

  protected readonly options = signal<ReportOption[]>([]);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly loading = signal(false);
  protected readonly loadError = signal(false);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.loadOptions()().pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.loading.set(false)),
    ).subscribe({
      next: options => this.options.set(options),
      error: () => this.loadError.set(true),
    });
  }

  protected select(id: number | null): void {
    const selection = this.options().find(option => option.value === id) ?? null;
    this.selectedId.set(selection?.value ?? null);
    this.selectionChange.emit(selection);
  }
}
