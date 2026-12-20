import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import {
  ProjectScopeStepDto,
  ProjectScopeStepSubTaskDto,
  ProjectScopeStepSubTasksClient,
  ProjectScopeStepTaskDto,
  ProjectScopeStepTasksClient,
  ProjectScopeStepsClient,
  SaveProjectScopeStepSubTaskCommand,
  SaveProjectScopeStepTaskCommand,
} from '../../../../nswag/api-client';
import { unwrap } from '../../../shared/utils/api-response.util';

/** A stage (/api/project-scope-steps), its tasks (/api/project-scope-step-tasks) and their sub-tasks (/api/project-scope-step-subtasks). */
@Injectable({ providedIn: 'root' })
export class StageTaskApiService {
  private readonly steps = inject(ProjectScopeStepsClient);
  private readonly tasks = inject(ProjectScopeStepTasksClient);
  private readonly subtasks = inject(ProjectScopeStepSubTasksClient);

  stage(id: number): Observable<ProjectScopeStepDto> {
    return this.steps.getById(id).pipe(unwrap());
  }

  tasksOf(stageId: number): Observable<ProjectScopeStepTaskDto[]> {
    return this.tasks.getByStepId(stageId).pipe(unwrap(), map((tasks) => tasks ?? []));
  }

  /** Create when the command has no id, update otherwise (also used to move a card). */
  saveTask(command: SaveProjectScopeStepTaskCommand): Observable<ProjectScopeStepTaskDto> {
    return (command.id ? this.tasks.update(command.id, command) : this.tasks.create(command)).pipe(unwrap());
  }

  deleteTask(id: number): Observable<boolean> {
    return this.tasks.delete(id).pipe(unwrap());
  }

  subtasksOf(taskId: number): Observable<ProjectScopeStepSubTaskDto[]> {
    return this.subtasks.getByTaskId(taskId).pipe(unwrap(), map((subtasks) => subtasks ?? []));
  }

  /** Create when the command has no id, update otherwise. */
  saveSubtask(command: SaveProjectScopeStepSubTaskCommand): Observable<ProjectScopeStepSubTaskDto> {
    return (command.id ? this.subtasks.update(command.id, command) : this.subtasks.create(command)).pipe(unwrap());
  }

  deleteSubtask(id: number): Observable<boolean> {
    return this.subtasks.delete(id).pipe(unwrap());
  }
}
