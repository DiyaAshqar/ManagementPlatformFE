import { Component, ChangeDetectionStrategy } from '@angular/core';

import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ChipModule } from 'primeng/chip';
import { TagModule } from 'primeng/tag';
import { DividerModule } from 'primeng/divider';
import { BadgeModule } from 'primeng/badge';
import { StatusBadgeComponent } from '../../shared/components/status-badge/status-badge.component';
import { BUSINESS_ENUMS, StatusEnumName } from '../../shared/models/business-enums';

@Component({
  selector: 'app-theme-showcase',
  standalone: true,
  imports: [
    ButtonModule,
    CardModule,
    InputTextModule,
    MessageModule,
    ChipModule,
    TagModule,
    DividerModule,
    BadgeModule,
    StatusBadgeComponent
],
  templateUrl: './theme-showcase.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./theme-showcase.component.scss']
})
export class ThemeShowcaseComponent {
  readonly statusGroups = (['quotationStatus', 'claimStatus', 'projectScopeStepStatus'] as const satisfies readonly StatusEnumName[])
    .map((type) => ({ type, values: BUSINESS_ENUMS[type] }));

  colors = [
    { name: 'Primary', var: '--primary-color', class: 'primary' },
    { name: 'Primary Hover', var: '--primary-color-hover', class: 'primary-hover' },
    { name: 'Secondary', var: '--secondary-color', class: 'secondary' },
    { name: 'Accent', var: '--accent-color', class: 'accent' },
    { name: 'Success', var: '--success-color', class: 'success' },
    { name: 'Warning', var: '--warning-color', class: 'warning' },
    { name: 'Danger', var: '--danger-color', class: 'danger' },
    { name: 'Info', var: '--info-color', class: 'info' }
  ];

  surfaces = [
    { name: 'Surface Ground', var: '--surface-ground' },
    { name: 'Surface Card', var: '--surface-card' },
    { name: 'Surface Border', var: '--surface-border' },
    { name: 'Background', var: '--background-color' }
  ];

  textColors = [
    { name: 'Text Primary', var: '--text-color' },
    { name: 'Text Secondary', var: '--text-secondary' },
    { name: 'Text Muted', var: '--text-muted' }
  ];
}
