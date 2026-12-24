import { NgClass, NgTemplateOutlet } from '@angular/common';
import { Component, booleanAttribute, contentChildren, input, signal, ChangeDetectionStrategy } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { UiTemplate } from './template.directive';

@Component({
  selector: 'p-card',
  imports: [NgTemplateOutlet],
  template: `
    <div class="ui-card p-card" [class]="styleClass()">
      @if (template('header'); as headerTemplate) { <ng-container *ngTemplateOutlet="headerTemplate" /> }
      <div class="ui-card-body p-card-body">
        @if (header()) { <div class="ui-card-title p-card-title">{{ header() }}</div> }
        @if (subheader()) { <div class="ui-card-subtitle p-card-subtitle">{{ subheader() }}</div> }
        <div class="ui-card-content p-card-content">
          @if (template('content'); as contentTemplate) { <ng-container *ngTemplateOutlet="contentTemplate" /> }
          <ng-content />
        </div>
        @if (template('footer'); as footerTemplate) { <ng-container *ngTemplateOutlet="footerTemplate" /> }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-card-host' },
})
export class UiCard {
  readonly header = input<string>();
  readonly subheader = input<string>();
  readonly styleClass = input<string>();
  private readonly templates = contentChildren(UiTemplate);
  protected template(name: string) { return this.templates().find(entry => entry.name() === name)?.template ?? null; }
}

@Component({
  selector: 'p-tag, p-badge',
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <span class="ui-tag p-tag" [ngClass]="styleClass()" [class.ui-tag-rounded]="rounded()" [attr.data-severity]="severity()"
      [attr.data-size]="size()">
      @if (icon()) { <i [ngClass]="icon()" aria-hidden="true"></i> }
      {{ value() }}
      <ng-content />
    </span>
  `,
})
export class UiTag {
  readonly value = input<string | number | null>();
  readonly severity = input<string>();
  readonly icon = input<string>();
  readonly size = input<string>();
  readonly styleClass = input<string>();
  readonly rounded = input(false, { transform: booleanAttribute });
}

@Component({
  selector: 'p-avatar',
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <span class="ui-avatar p-avatar" [ngClass]="styleClass()" [attr.data-size]="size()" [class.ui-avatar-circle]="shape() === 'circle'">
      @if (image()) {
        <img [src]="image()" alt="" />
      } @else if (label()) {
        {{ label() }}
      } @else if (icon()) {
        <i [ngClass]="icon()" aria-hidden="true"></i>
      }
    </span>
  `,
})
export class UiAvatar {
  readonly image = input<string | null>();
  readonly label = input<string>();
  readonly icon = input<string>();
  readonly size = input<string>();
  readonly shape = input<string>();
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-avatarGroup, p-avatargroup',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-avatar-group' },
})
export class UiAvatarGroup {}

@Component({
  selector: 'p-chip',
  imports: [NgClass, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (visible()) {
      <span class="ui-chip p-chip" [ngClass]="styleClass()">
        @if (icon()) { <i [ngClass]="icon()" aria-hidden="true"></i> }
        {{ label() }}<ng-content />
        @if (removable()) {
          <button type="button" [attr.aria-label]="'common.delete' | translate" (click)="visible.set(false)">
            <i class="pi pi-times" aria-hidden="true"></i>
          </button>
        }
      </span>
    }
  `,
})
export class UiChip {
  readonly label = input<string>();
  readonly icon = input<string>();
  readonly styleClass = input<string>();
  readonly removable = input(false, { transform: booleanAttribute });
  protected readonly visible = signal(true);
}

@Component({
  selector: 'p-skeleton',
  imports: [NgClass],
  template: `
    <span class="ui-skeleton p-skeleton" [ngClass]="styleClass()" [style.width]="width()" [style.height]="height()"
      [style.border-radius]="shape() === 'circle' ? '50%' : borderRadius()" aria-hidden="true"></span>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-skeleton-host' },
})
export class UiSkeleton {
  readonly width = input('100%');
  readonly height = input('1rem');
  readonly shape = input('rectangle');
  readonly borderRadius = input('var(--border-radius)');
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-progressBar, p-progressbar',
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-progress-bar p-progressbar" [ngClass]="styleClass()" role="progressbar" [attr.aria-valuenow]="value()">
      <div class="ui-progress-value p-progressbar-value" [style.width.%]="value() ?? 0">
        @if (showValue()) { {{ value() ?? 0 }}% }
      </div>
    </div>
  `,
})
export class UiProgressBar {
  readonly value = input<number>();
  readonly showValue = input(true, { transform: booleanAttribute });
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-progressSpinner, p-progressspinner',
  imports: [NgClass, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-spinner" [ngClass]="styleClass()" role="status" [attr.aria-label]="'common.loading' | translate">
      <svg viewBox="0 0 40 40" [style.animation-duration]="animationDuration()" aria-hidden="true">
        <circle cx="20" cy="20" r="16" [attr.stroke-width]="strokeWidth()" />
      </svg>
    </div>
  `,
})
export class UiSpinner {
  readonly strokeWidth = input('3');
  readonly animationDuration = input('1s');
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-message',
  imports: [NgClass],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="ui-message p-message" [ngClass]="styleClass()" [attr.data-severity]="severity()" role="status">
      <i class="pi" [class.pi-check-circle]="severity() === 'success'"
        [class.pi-exclamation-triangle]="severity() === 'warn' || severity() === 'error'"
        [class.pi-info-circle]="!['warn', 'error', 'success'].includes(severity())" aria-hidden="true"></i>
      <span>{{ text() }}<ng-content /></span>
    </div>
  `,
})
export class UiMessage {
  readonly text = input<string>();
  readonly severity = input('info');
  readonly styleClass = input<string>();
}

@Component({
  selector: 'p-divider',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'ui-divider', role: 'separator' },
})
export class UiDivider {}

export const CardModule = [UiCard, UiTemplate] as const;
export const TagModule = UiTag;
export const BadgeModule = UiTag;
export const AvatarModule = UiAvatar;
export const AvatarGroupModule = [UiAvatarGroup, UiAvatar] as const;
export const ChipModule = UiChip;
export const SkeletonModule = UiSkeleton;
export const ProgressBarModule = UiProgressBar;
export const ProgressSpinnerModule = UiSpinner;
export const MessageModule = UiMessage;
export const DividerModule = UiDivider;
export { UiTemplate } from './template.directive';
