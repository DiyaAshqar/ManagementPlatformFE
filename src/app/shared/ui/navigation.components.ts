import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, TemplateRef, booleanAttribute, computed, contentChild, inject, input, model, ChangeDetectionStrategy } from '@angular/core';

type NavigationValue = string | number;
let nextNavigationId = 0;

@Component({
  selector: 'p-tabs',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-tabs ui-tabs" [class]="styleClass()"><ng-content /></div>',
})
export class UiTabs {
  readonly value = model<NavigationValue>('0');
  readonly styleClass = input<string>();
  private readonly uid = `ui-tabs-${++nextNavigationId}`;

  active(value: NavigationValue): boolean { return String(this.value()) === String(value); }
  tabId(value: NavigationValue): string { return `${this.uid}-tab-${value}`; }
  panelId(value: NavigationValue): string { return `${this.uid}-panel-${value}`; }
}

@Component({
  selector: 'p-tablist',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-tablist p-tablist-tab-list ui-tablist" role="tablist" (keydown)="navigate($event)"><ng-content /></div>',
})
export class UiTabList {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected navigate(event: KeyboardEvent): void {
    const buttons = [...this.host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const current = buttons.indexOf(event.target as HTMLButtonElement);
    if (current === -1) return;
    const rtl = getComputedStyle(this.host).direction === 'rtl';
    const delta = event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : event.key === 'ArrowRight' ? (rtl ? -1 : 1) : 0;
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : delta ? (current + delta + buttons.length) % buttons.length : current;
    if (index === current) return;
    event.preventDefault();
    buttons[index].focus();
    buttons[index].click();
  }
}

@Component({
  selector: 'p-tab',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button type="button" class="p-tab ui-tab" role="tab" [id]="tabs.tabId(value())"
      [class.p-tab-active]="active()" [attr.aria-selected]="active()" [attr.aria-controls]="tabs.panelId(value())"
      [tabindex]="active() ? 0 : -1" (click)="tabs.value.set(value())"><ng-content /></button>
  `,
})
export class UiTab {
  readonly value = input.required<NavigationValue>();
  protected readonly tabs = inject(UiTabs);
  protected readonly active = computed(() => this.tabs.active(this.value()));
}

@Component({
  selector: 'p-tabpanels',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-tabpanels ui-tabpanels"><ng-content /></div>',
})
export class UiTabPanels {}

@Component({
  selector: 'p-tabpanel',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="p-tabpanel ui-tabpanel" role="tabpanel" [id]="tabs.panelId(value())" [attr.aria-labelledby]="tabs.tabId(value())"
      [hidden]="!tabs.active(value())"><ng-content /></div>
  `,
})
export class UiTabPanel {
  readonly value = input.required<NavigationValue>();
  protected readonly tabs = inject(UiTabs);
}

@Component({
  selector: 'p-accordion',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-accordion ui-accordion"><ng-content /></div>',
})
export class UiAccordion {
  readonly value = model<NavigationValue | undefined>();
}

@Component({
  selector: 'p-accordion-panel',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-accordionpanel ui-accordion-panel" [class.p-accordionpanel-active]="active()"><ng-content /></div>',
})
export class UiAccordionPanel {
  readonly value = input.required<NavigationValue>();
  private readonly accordion = inject(UiAccordion);
  readonly id = `ui-accordion-${++nextNavigationId}`;
  readonly active = computed(() => this.accordion.value() === this.value());
  toggle(): void { this.accordion.value.set(this.active() ? undefined : this.value()); }
}

@Component({
  selector: 'p-accordion-header',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <button class="p-accordionheader ui-accordion-toggle" type="button" [id]="panel.id + '-title'"
      [attr.aria-expanded]="panel.active()" [attr.aria-controls]="panel.id" (click)="panel.toggle()">
      <span><ng-content /></span><i class="pi" [class.pi-chevron-down]="!panel.active()"
        [class.pi-chevron-up]="panel.active()" aria-hidden="true"></i>
    </button>
  `,
})
export class UiAccordionHeader {
  protected readonly panel = inject(UiAccordionPanel);
}

@Component({
  selector: 'p-accordion-content',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <section class="p-accordioncontent ui-accordion-content" [id]="panel.id" [attr.aria-labelledby]="panel.id + '-title'"
      [hidden]="!panel.active()"><ng-content /></section>
  `,
})
export class UiAccordionContent {
  protected readonly panel = inject(UiAccordionPanel);
}

@Component({
  selector: 'p-stepper',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-stepper ui-stepper"><ng-content /></div>',
})
export class UiStepper {
  readonly value = model<NavigationValue>(1);
  readonly linear = input(false, { transform: booleanAttribute });
  readonly id = `ui-stepper-${++nextNavigationId}`;
  activate(value: NavigationValue): void { this.value.set(value); }
}

@Component({
  selector: 'p-step-list',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-steplist ui-step-list" role="list"><ng-content /></div>',
})
export class UiStepList {}

@Component({
  selector: 'p-step',
  host: { '[class.ui-step-complete]': 'completed()' },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="p-step ui-step" [class.p-step-active]="active()" role="listitem">
      <button class="p-step-header ui-step-header" type="button"
        [attr.aria-current]="active() ? 'step' : null" [disabled]="stepper.linear() && !active()"
        (click)="stepper.activate(value())">
        <span class="p-step-number ui-step-number">{{ value() }}</span>
        <span class="p-step-title ui-step-title"><ng-content /></span>
      </button>
    </div>
  `,
})
export class UiStep {
  readonly value = input.required<NavigationValue>();
  protected readonly stepper = inject(UiStepper);
  protected readonly active = computed(() => this.stepper.value() === this.value());
  protected readonly completed = computed(() => Number(this.value()) < Number(this.stepper.value()));
}

@Component({
  selector: 'p-step-panels',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '<div class="p-steppanels ui-step-panels"><ng-content /></div>',
})
export class UiStepPanels {}

@Component({
  selector: 'p-step-panel',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (stepper.value() === value()) {
      <div class="p-steppanel ui-step-panel">
        <ng-container *ngTemplateOutlet="content() ?? null; context: { activateCallback: activate }" />
      </div>
    }
  `,
})
export class UiStepPanel {
  readonly value = input.required<NavigationValue>();
  protected readonly stepper = inject(UiStepper);
  protected readonly content = contentChild<TemplateRef<unknown>>('content');
  protected readonly activate = (value: NavigationValue) => this.stepper.activate(value);
}

export const TabsModule = [UiTabs, UiTabList, UiTab, UiTabPanels, UiTabPanel] as const;
export const AccordionModule = [UiAccordion, UiAccordionPanel, UiAccordionHeader, UiAccordionContent] as const;
export const StepperModule = [UiStepper, UiStepList, UiStep, UiStepPanels, UiStepPanel] as const;
