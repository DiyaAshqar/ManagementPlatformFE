import { Directive, inject, input, TemplateRef } from '@angular/core';

@Directive({ selector: 'ng-template[pTemplate]' })
export class UiTemplate {
  readonly name = input.required<string>({ alias: 'pTemplate' });
  readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
