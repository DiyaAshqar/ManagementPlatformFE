import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';

import { TemplateDto } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { TemplateApiService } from '../../services/template-api.service';

/** Stage templates register: the base for quotation steps, payment terms and project scopes. */
@Component({
  selector: 'app-office-template-list',
  standalone: true,
  imports: [RouterLink, TranslatePipe, ButtonModule, SkeletonModule, TableModule, LoadErrorComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  templateUrl: './template-list.component.html',
})
export class OfficeTemplateListComponent {
  private readonly api = inject(TemplateApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  protected readonly templates = rxResource({ stream: () => this.api.list() });
  protected readonly skeletonRows = [1, 2, 3, 4];

  protected open(template: TemplateDto): void {
    this.router.navigate(['/office/stage-templates', template.id]);
  }

  protected async remove(template: TemplateDto): Promise<void> {
    if (!(await this.confirm.delete(template.title ?? ''))) return;
    // A failure is reported by the HTTP interceptors.
    this.api.delete(template.id!).subscribe({ next: () => this.templates.reload(), error: () => undefined });
  }
}
