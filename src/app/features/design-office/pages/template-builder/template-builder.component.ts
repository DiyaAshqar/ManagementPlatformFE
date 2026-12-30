import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TextareaModule } from 'primeng/textarea';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { finalize } from 'rxjs';

import { environment } from '../../../../../environments/environment';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { EnumLabelPipe, injectEnumOptions } from '../../../../shared/pipes/enum-label.pipe';
import { readFieldErrors } from '../../../../shared/utils/api-response.util';
import { TemplateApiService } from '../../services/template-api.service';
import {
  DutyDraft,
  StepDraft,
  TEXT_MAX_LENGTH,
  TemplateDraft,
  claimTotal,
  emptyDuty,
  emptyStep,
  emptyTemplate,
  stepsBefore,
  toCommand,
  toDraft,
  validate,
} from './template-draft';

const LIST_URL = '/office/stage-templates';

/** Stages Builder: create a template, or open a saved one. */
@Component({
  selector: 'app-office-template-builder',
  standalone: true,
  imports: [
    DragDropModule, FormsModule, RouterLink, TranslatePipe, ButtonModule, InputNumberModule, InputTextModule, MessageModule,
    SelectModule, SkeletonModule, TextareaModule, ToggleSwitchModule, EnumLabelPipe, LoadErrorComponent,
  ],
  templateUrl: './template-builder.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './template-builder.component.scss',
})
export class OfficeTemplateBuilderComponent {
  private readonly api = inject(TemplateApiService);
  private readonly router = inject(Router);
  private readonly routeId = inject(ActivatedRoute).snapshot.paramMap.get('id');

  protected readonly maxLength = TEXT_MAX_LENGTH;
  protected readonly stepTypes = injectEnumOptions('templateStepType');

  protected readonly draft = signal<TemplateDraft | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly saving = signal(false);
  protected readonly saveFailed = signal(false);
  protected readonly saveFieldErrors = signal<string[]>([]);
  protected readonly reordering = signal(false);
  private readonly selectedKey = signal<number | null>(null);
  private readonly submitted = signal(false);

  protected readonly total = computed(() => claimTotal(this.draft() ?? emptyTemplate()));
  /** Errors stay hidden until the first save attempt, then update while typing. */
  protected readonly errors = computed(() => {
    const draft = this.draft();
    return draft && this.submitted() ? validate(draft) : null;
  });
  protected readonly selected = computed(() => this.draft()?.steps.find((step) => step.key === this.selectedKey()) ?? null);
  /** The earlier steps; only saved ones have an id to point at. */
  protected readonly returnOptions = computed(() => {
    const draft = this.draft();
    const selected = this.selected();
    if (!draft || !selected) return [];
    const options = stepsBefore(draft, selected);
    // A saved choice that is no longer before this step stays visible, with its error, until it is changed.
    const current = draft.steps.find((step) => step.id && step.id === selected.returnToStepId);
    return (current && !options.includes(current) ? [...options, current] : options)
      .map((step) => ({ label: step.name, value: step.id }));
  });
  /** See `features.templateUpdate`: a saved template is read-only (except its order) until the backend is fixed. */
  protected readonly locked = computed(() => !!this.draft()?.id && !environment.features.templateUpdate);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.loadFailed.set(false);
    if (this.routeId === null) {
      this.show(emptyTemplate());
      return;
    }
    const id = Number(this.routeId);
    if (!Number.isInteger(id) || id < 1) {
      this.loadFailed.set(true);
      return;
    }
    this.api.get(id).subscribe({
      next: (template) => this.show(toDraft(template)),
      error: () => this.loadFailed.set(true),
    });
  }

  protected select(step: StepDraft): void {
    this.selectedKey.set(step.key);
  }

  protected setTitle(title: string): void {
    this.patch({ title });
  }

  protected updateStep(changes: Partial<StepDraft>): void {
    const key = this.selectedKey();
    this.patch({ steps: this.draft()!.steps.map((step) => (step.key === key ? { ...step, ...changes } : step)) });
  }

  protected addStep(): void {
    const step = emptyStep();
    this.patch({ steps: [...this.draft()!.steps, step] });
    this.select(step);
  }

  protected removeStep(removed: StepDraft): void {
    const steps = this.draft()!.steps
      .filter((step) => step.key !== removed.key)
      .map((step) => (removed.id && step.returnToStepId === removed.id ? { ...step, returnToStepId: null } : step));
    this.patch({ steps });
    this.selectedKey.set(steps[0]?.key ?? null);
  }

  protected addDuty(): void {
    this.patch({ duties: [...this.draft()!.duties, emptyDuty()] });
  }

  protected updateDuty(changed: DutyDraft, duty: string): void {
    this.patch({ duties: this.draft()!.duties.map((item) => (item.key === changed.key ? { ...item, duty } : item)) });
  }

  protected removeDuty(removed: DutyDraft): void {
    this.patch({ duties: this.draft()!.duties.filter((item) => item.key !== removed.key) });
  }

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  protected move(from: number, to: number): void {
    const draft = this.draft();
    if (!draft || from === to || to < 0 || to >= draft.steps.length || this.reordering()) return;
    const previous = draft.steps;
    const steps = [...previous];
    moveItemInArray(steps, from, to);
    this.patch({ steps });

    // New steps have no id yet: their order is sent with the next save instead.
    if (!draft.id || steps.some((step) => !step.id)) return;
    this.reordering.set(true);
    this.api.reorderSteps(draft.id, steps.map((step) => step.id)).pipe(
      finalize(() => this.reordering.set(false)),
    ).subscribe({ error: () => this.restoreOrder(previous) });
  }

  protected save(): void {
    const draft = this.draft();
    if (!draft || this.saving() || this.locked()) return;
    this.submitted.set(true);
    this.saveFailed.set(false);
    this.saveFieldErrors.set([]);
    const errors = validate(draft);
    if (errors) {
      const invalid = draft.steps.find((step) => errors.steps[step.key]);
      if (invalid) this.select(invalid);
      return;
    }

    this.saving.set(true);
    this.api.save(toCommand(draft)).pipe(finalize(() => this.saving.set(false))).subscribe({
      next: (saved) => {
        if (draft.id) this.show(toDraft(saved));
        else this.router.navigate([LIST_URL, saved.id], { replaceUrl: true });
      },
      // The form keeps what was typed, so nothing is lost.
      error: (error) => {
        const messages = [...new Set(Object.values(readFieldErrors(error)).flat())];
        this.saveFieldErrors.set(messages);
        this.saveFailed.set(!messages.length);
      },
    });
  }

  private show(draft: TemplateDraft): void {
    this.submitted.set(false);
    this.draft.set(draft);
    this.selectedKey.set(draft.steps[0]?.key ?? null);
  }

  private patch(changes: Partial<TemplateDraft>): void {
    this.saveFieldErrors.set([]);
    this.draft.update((draft) => draft && { ...draft, ...changes });
  }

  /** Puts the steps back in their old order but keeps edits made meanwhile. */
  private restoreOrder(previous: readonly StepDraft[]): void {
    const position = new Map(previous.map((step, index) => [step.key, index]));
    const rank = (step: StepDraft) => position.get(step.key) ?? previous.length;
    this.patch({ steps: [...this.draft()!.steps].sort((a, b) => rank(a) - rank(b)) });
  }
}
