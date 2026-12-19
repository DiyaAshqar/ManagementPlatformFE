import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { SaveTemplateCommand, TemplateClient, TemplateDto } from '../../../../nswag/api-client';
import { unwrap } from '../../../shared/utils/api-response.util';

/** Stage templates (GET/POST/DELETE /api/Template). */
@Injectable({ providedIn: 'root' })
export class TemplateApiService {
  private readonly client = inject(TemplateClient);

  list(): Observable<TemplateDto[]> {
    return this.client.getAll().pipe(unwrap());
  }

  get(id: number): Observable<TemplateDto> {
    return this.client.getById(id).pipe(unwrap());
  }

  /** Creates the template when the command has no id, otherwise replaces its steps and duties. */
  save(command: SaveTemplateCommand): Observable<TemplateDto> {
    return this.client.save(command).pipe(unwrap());
  }

  /** `stepIds` must hold every saved step of the template, in the new order. */
  reorderSteps(id: number, stepIds: number[]): Observable<boolean> {
    return this.client.reorderSteps(id, stepIds).pipe(unwrap());
  }

  delete(id: number): Observable<boolean> {
    return this.client.delete(id).pipe(unwrap());
  }
}
