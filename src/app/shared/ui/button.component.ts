import { NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, booleanAttribute, computed, inject, input, output, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'p-button, button[pButton]',
  imports: [NgClass, NgTemplateOutlet],
  host: {
    '[class.ui-button-host]': '!native',
    '[class.ui-button]': 'native',
    '[class.p-button]': 'native',
    '[attr.disabled]': 'native && inactive() ? "" : null',
    '[attr.type]': 'native ? type() : null',
    '(click)': 'handleClick($event)',
  },
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (native) {
      <ng-container *ngTemplateOutlet="content" />
    } @else {
      <button class="ui-button p-button" [ngClass]="classes()" [attr.type]="type()" [disabled]="inactive()"
        [attr.aria-label]="accessibleLabel" [attr.aria-pressed]="pressed" [attr.aria-busy]="loading() || null">
        <ng-container *ngTemplateOutlet="content" />
      </button>
    }
    <ng-template #content>
      @if ((icon() || loading()) && iconPos() !== 'right') {
        <i class="ui-button-icon p-button-icon" [ngClass]="loading() ? 'pi pi-spinner pi-spin' : icon()" aria-hidden="true"></i>
      }
      <ng-content />
      @if (label()) { <span class="ui-button-label p-button-label">{{ label() }}</span> }
      @if ((icon() || loading()) && iconPos() === 'right') {
        <i class="ui-button-icon p-button-icon" [ngClass]="loading() ? 'pi pi-spinner pi-spin' : icon()" aria-hidden="true"></i>
      }
      @if (badge() != null) { <span class="ui-button-badge">{{ badge() }}</span> }
    </ng-template>
  `,
})
export class UiButton {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly native = this.element.localName === 'button';
  readonly type = input('button');
  readonly label = input<string>();
  readonly icon = input<string>();
  readonly iconPos = input('left');
  readonly ariaLabel = input<string>();
  readonly ariaPressed = input<boolean | string | null>();
  readonly severity = input<string>();
  readonly size = input<string>();
  readonly styleClass = input<string>();
  readonly badge = input<string | number>();
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly loading = input(false, { transform: booleanAttribute });
  readonly outlined = input(false, { transform: booleanAttribute });
  readonly text = input(false, { transform: booleanAttribute });
  readonly rounded = input(false, { transform: booleanAttribute });
  readonly raised = input(false, { transform: booleanAttribute });
  readonly onClick = output<MouseEvent>();

  protected readonly inactive = computed(() => this.disabled() || this.loading());
  protected get accessibleLabel(): string | null {
    return this.ariaLabel() ?? this.element.getAttribute('aria-label') ?? this.label() ?? null;
  }
  protected get pressed(): boolean | string | null {
    return this.ariaPressed() ?? this.element.getAttribute('aria-pressed');
  }
  protected readonly classes = computed(() => [
    this.styleClass() ?? '',
    this.severity() ? `ui-button-${this.severity()}` : '',
    this.size() === 'small' ? 'ui-button-sm' : this.size() === 'large' ? 'ui-button-lg' : '',
    this.outlined() ? 'ui-button-outlined' : '',
    this.text() ? 'ui-button-text' : '',
    this.rounded() ? 'ui-button-rounded' : '',
    this.raised() ? 'ui-button-raised' : '',
    !this.label() && this.icon() ? 'ui-button-icon-only' : '',
  ].filter(Boolean).flatMap(name => name.startsWith('ui-button-') ? [name, name.replace('ui-', 'p-')] : [name]).join(' '));

  protected handleClick(event: MouseEvent): void {
    if (!this.inactive()) this.onClick.emit(event);
  }
}

export const ButtonModule = UiButton;
