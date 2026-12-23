import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  AssignProjectUsersCommand,
  CreateProjectCommand,
  GetProjectDto,
  ProjectClient,
  ProjectScopeDto,
  ProjectScopeStepDto,
  ProjectScopeStepStatus,
  ProjectStatus,
  ProjectType,
  ProjectUserDto,
  UnassignProjectUsersCommand,
} from '../../../../nswag/api-client';
import { PagedResult, unwrap, unwrapPaged } from '../../../shared/utils/api-response.util';

export interface ProjectListQuery {
  page: number;
  size: number;
  title?: string;
  clientId?: number;
  scopeName?: string;
  stepStatus?: ProjectScopeStepStatus;
  status?: ProjectStatus;
}

/** The step a project is on and the scope it belongs to. */
export interface ProjectPosition {
  scope?: ProjectScopeDto;
  step: ProjectScopeStepDto;
}

const byOrder = (a: { displayOrder?: number }, b: { displayOrder?: number }) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0);

/** Every step of the project, scope by scope, in display order. */
export function projectSteps(project: GetProjectDto): ProjectPosition[] {
  return (project.projectScopes ?? []).flatMap((scope) =>
    [...(scope.steps ?? [])].sort(byOrder).map((step) => ({ scope, step })));
}

/**
 * The step the project is on. The backend sends `currentStep`, but leaves it empty until work starts,
 * so fall back to the first step that is not completed.
 */
export function currentPosition(project: GetProjectDto): ProjectPosition | null {
  const steps = projectSteps(project);
  if (project.currentStep) {
    const known = steps.find(({ step }) => step.id === project.currentStep!.id);
    return known ?? { scope: project.currentStep.projectScope, step: project.currentStep };
  }
  return steps.find(({ step }) => step.status !== ProjectScopeStepStatus.Completed) ?? null;
}

/**
 * Consultation projects (/api/Project). The list defaults to construction projects,
 * so every request names the consultation type.
 */
@Injectable({ providedIn: 'root' })
export class OfficeProjectApiService {
  private readonly client = inject(ProjectClient);

  list(query: ProjectListQuery): Observable<PagedResult<GetProjectDto>> {
    return this.client.getAllProjects(
      query.page,
      query.size,
      query.title || undefined,
      ProjectType.Consultation,
      query.clientId,
      query.scopeName || undefined,
      query.stepStatus,
      query.status,
    ).pipe(unwrapPaged());
  }

  get(id: number): Observable<GetProjectDto> {
    return this.client.getProjectById(id).pipe(unwrap());
  }

  /**
   * There is no PUT: the create endpoint updates when the command has an id, and replaces every plain field.
   * An id that no longer exists creates a new project, so read the project right before.
   */
  update(command: CreateProjectCommand): Observable<number> {
    return this.client.createProject(command).pipe(unwrap());
  }

  delete(id: number): Observable<boolean> {
    return this.client.deleteProject(id).pipe(unwrap());
  }

  users(projectId: number): Observable<ProjectUserDto[]> {
    return this.client.getProjectUsers(projectId).pipe(unwrap(), map((users) => users ?? []));
  }

  /** Returns the whole team after the change. */
  assign(projectId: number, userIds: number[]): Observable<ProjectUserDto[]> {
    return this.client.assignProjectUsers(projectId, new AssignProjectUsersCommand({ projectId, userIds, replaceExisting: false }))
      .pipe(unwrap(), map((users) => users ?? []));
  }

  /** Returns the whole team after the change. */
  unassign(projectId: number, userIds: number[]): Observable<ProjectUserDto[]> {
    return this.client.unassignProjectUsers(projectId, new UnassignProjectUsersCommand({ projectId, userIds }))
      .pipe(unwrap(), map((users) => users ?? []));
  }
}
