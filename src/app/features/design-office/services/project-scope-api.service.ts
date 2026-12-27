import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  CreateProjectScopeFromTemplateCommand,
  ProjectScopeDto,
  ProjectScopeStepDto,
  ProjectScopeStepsClient,
  ProjectScopesClient,
  SaveProjectScopeCommand,
  SaveProjectScopeStepCommand,
} from '../../../../nswag/api-client';
import { unwrap } from '../../../shared/utils/api-response.util';

/** Scopes of a consultation project (/api/project-scopes) and their steps (/api/project-scope-steps). */
@Injectable({ providedIn: 'root' })
export class ProjectScopeApiService {
  private readonly scopes = inject(ProjectScopesClient);
  private readonly steps = inject(ProjectScopeStepsClient);

  /** Each scope comes with its steps. */
  byProject(projectId: number): Observable<ProjectScopeDto[]> {
    return this.scopes.getByProjectId(projectId).pipe(unwrap(), map((scopes) => scopes ?? []));
  }

  stepsOf(scopeId: number): Observable<ProjectScopeStepDto[]> {
    return this.steps.getByScopeId(scopeId).pipe(unwrap(), map((steps) => steps ?? []));
  }

  /** Create when the command has no id, update otherwise. */
  saveScope(command: SaveProjectScopeCommand): Observable<ProjectScopeDto> {
    return (command.id ? this.scopes.update(command.id, command) : this.scopes.create(command)).pipe(unwrap());
  }

  /** Copies the template's stages, except the excluded ones, into a new scope. */
  createFromTemplate(command: CreateProjectScopeFromTemplateCommand): Observable<ProjectScopeDto> {
    return this.scopes.createFromTemplate(command).pipe(unwrap());
  }

  /** `stepIds` must hold every stage of the scope, in the new order. */
  reorderSteps(scopeId: number, stepIds: number[]): Observable<boolean> {
    return this.scopes.reorderSteps(scopeId, stepIds).pipe(unwrap());
  }

  deleteScope(id: number): Observable<boolean> {
    return this.scopes.delete(id).pipe(unwrap());
  }

  /** Create when the command has no id, update otherwise. */
  saveStep(command: SaveProjectScopeStepCommand): Observable<ProjectScopeStepDto> {
    return (command.id ? this.steps.update(command.id, command) : this.steps.create(command)).pipe(unwrap());
  }

  /** The only way to complete a step: the backend refuses it in `saveStep`, and here while a task is still open. */
  completeStep(id: number): Observable<ProjectScopeStepDto> {
    return this.steps.complete(id).pipe(unwrap());
  }

  deleteStep(id: number): Observable<boolean> {
    return this.steps.delete(id).pipe(unwrap());
  }
}
