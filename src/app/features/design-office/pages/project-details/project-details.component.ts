import { Component, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonModule } from 'primeng/button';
import { MultiSelectModule } from 'primeng/multiselect';
import { SkeletonModule } from 'primeng/skeleton';
import { TabsModule } from 'primeng/tabs';
import { EMPTY, Subject, catchError, finalize, map, switchMap } from 'rxjs';

import { GetProjectDto, ProjectScopeDto, ProjectUserDto } from '../../../../../nswag/api-client';
import { LoadErrorComponent } from '../../../../shared/components/load-error/load-error.component';
import { StatusBadgeComponent } from '../../../../shared/components/status-badge/status-badge.component';
import { BusinessDatePipe } from '../../../../shared/pipes/business-date.pipe';
import { EnumLabelPipe } from '../../../../shared/pipes/enum-label.pipe';
import { MoneyPipe } from '../../../../shared/pipes/money.pipe';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { LookupService } from '../../../../shared/services/lookup.service';
import { resourceValue } from '../../../../shared/utils/resource.util';
import { ApiResponseError } from '../../../../shared/utils/api-response.util';
import { ClaimsListComponent } from '../../components/claims-list/claims-list.component';
import { EditProjectDialogComponent } from '../../components/edit-project-dialog/edit-project-dialog.component';
import { ProjectScopesComponent } from '../../components/project-scopes/project-scopes.component';
import { ReceiptsListComponent } from '../../components/receipts-list/receipts-list.component';
import { OfficeProjectApiService, currentPosition } from '../../services/office-project-api.service';

export type ProjectTab = 'overview' | 'scopes' | 'claims' | 'receipts';

/** Consultation project details (ICON-48): header, edit, team and delete; scopes and stages (ICON-49); claims (ICON-51); receipts (ICON-52). */
@Component({
  selector: 'app-office-project-details',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslatePipe, ButtonModule, MultiSelectModule, SkeletonModule, TabsModule,
    LoadErrorComponent, ClaimsListComponent, EditProjectDialogComponent, ProjectScopesComponent, ReceiptsListComponent, StatusBadgeComponent, BusinessDatePipe, EnumLabelPipe, MoneyPipe,
  ],
  templateUrl: './project-details.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './project-details.component.scss',
})
export class OfficeProjectDetailsComponent {
  private readonly api = inject(OfficeProjectApiService);
  private readonly lookups = inject(LookupService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly statusRefresh = new Subject<number>();
  private routeId = 0;

  protected readonly project = signal<GetProjectDto | null>(null);
  protected readonly loadFailed = signal(false);
  protected readonly notFound = signal(false);
  protected readonly deleting = signal(false);
  protected readonly editing = signal(false);
  protected tab: string | number = 'overview' satisfies ProjectTab;
  /** The scopes tab loads its data once it is first opened, then stays loaded. */
  protected scopesOpened = false;

  protected readonly team = signal<ProjectUserDto[]>([]);
  protected readonly teamLoading = signal(true);
  protected readonly teamFailed = signal(false);
  /** Team changes run one at a time so a rollback never undoes another change. */
  protected readonly teamBusy = signal(false);
  protected toAdd: number[] = [];

  private readonly clients = rxResource({ stream: () => this.lookups.clients() });
  private readonly users = rxResource({ stream: () => this.lookups.users() });

  protected readonly clientName = computed(() => {
    const project = this.project();
    const id = project?.clientId;
    const client = (resourceValue(this.clients) ?? []).find((item) => item.id === id);
    return project?.client?.trim() || client?.contactPerson?.trim() || (id ? `#${id}` : '—');
  });

  protected readonly position = computed(() => {
    const project = this.project();
    return project ? currentPosition(project) : null;
  });

  /** Active users who are not on the team yet. */
  protected readonly userOptions = computed(() => {
    const onTeam = new Set(this.team().map((member) => member.userId));
    return (resourceValue(this.users) ?? [])
      .filter((user) => user.id != null && user.isActive !== false && !onTeam.has(user.id))
      .map((user) => ({ label: user.fullName?.trim() || user.email || `#${user.id}`, value: user.id! }));
  });

  constructor() {
    this.statusRefresh.pipe(
      switchMap((id) => this.api.get(id).pipe(
        map(({ status }) => ({ id, status })),
        catchError(() => EMPTY),
      )),
      takeUntilDestroyed(),
    ).subscribe(({ id, status }) => {
      const project = this.project();
      if (status && project?.id === id && project.status !== status) {
        this.project.set(new GetProjectDto({ ...project, status }));
      }
    });

    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.routeId = Number(params.get('id'));
      this.project.set(null);
      this.team.set([]);
      this.toAdd = [];
      this.tab = 'overview';
      this.scopesOpened = false;
      this.editing.set(false);
      this.load();
    });
  }

  protected load(): void {
    this.loadFailed.set(false);
    this.notFound.set(false);
    if (!Number.isInteger(this.routeId) || this.routeId <= 0) {
      this.notFound.set(true);
      return;
    }
    const id = this.routeId;
    this.api.get(id).subscribe({
      next: (project) => {
        if (id !== this.routeId) return;
        this.project.set(project);
        this.loadTeam();
      },
      // The backend answers an unknown id with `succeeded: false`.
      error: (error) => {
        if (id !== this.routeId) return;
        if (error instanceof ApiResponseError) this.notFound.set(true);
        else this.loadFailed.set(true);
      },
    });
  }

  protected onEdited(): void {
    this.editing.set(false);
    this.load();
  }

  protected refreshProjectStatus(): void {
    this.statusRefresh.next(this.routeId);
  }

  /** The scopes tab changed the scopes: the header follows the current step. */
  protected onScopes(scopes: ProjectScopeDto[]): void {
    this.scopesOpened = true;
    const project = this.project();
    if (project) this.project.set(new GetProjectDto({ ...project, projectScopes: scopes, currentStep: undefined }));
  }

  protected loadTeam(): void {
    const id = this.routeId;
    this.teamLoading.set(true);
    this.teamFailed.set(false);
    this.api.users(id).pipe(finalize(() => this.teamLoading.set(false))).subscribe({
      next: (team) => { if (id === this.routeId) this.team.set(team); },
      error: () => { if (id === this.routeId) this.teamFailed.set(true); },
    });
  }

  /** Shows the new members at once and puts the team back if the server refuses. */
  protected addMembers(): void {
    const ids = this.toAdd;
    if (!ids.length || this.teamBusy()) return;
    const before = this.team();
    const users = new Map((resourceValue(this.users) ?? []).map((user) => [user.id, user]));
    this.team.set([...before, ...ids.map((userId) => new ProjectUserDto({
      userId,
      projectId: this.routeId,
      fullName: users.get(userId)?.fullName,
      email: users.get(userId)?.email,
      roles: users.get(userId)?.roles,
    }))]);
    this.toAdd = [];
    this.teamBusy.set(true);
    this.api.assign(this.routeId, ids).pipe(finalize(() => this.teamBusy.set(false))).subscribe({
      next: (team) => this.team.set(team),
      // The interceptor shows the error.
      error: () => {
        this.team.set(before);
        this.toAdd = ids;
      },
    });
  }

  protected removeMember(member: ProjectUserDto): void {
    if (member.userId == null || this.teamBusy()) return;
    const before = this.team();
    this.team.set(before.filter((item) => item.userId !== member.userId));
    this.teamBusy.set(true);
    this.api.unassign(this.routeId, [member.userId]).pipe(finalize(() => this.teamBusy.set(false))).subscribe({
      next: (team) => this.team.set(team),
      error: () => this.team.set(before),
    });
  }

  protected memberName(member: ProjectUserDto): string {
    return member.fullName?.trim() || member.email || `#${member.userId}`;
  }

  protected initials(member: ProjectUserDto): string {
    return this.memberName(member).split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  }

  protected async remove(): Promise<void> {
    const project = this.project();
    if (!project?.id || this.deleting()) return;
    if (!(await this.confirm.delete(project.title || project.projectNumber || `#${project.id}`))) return;
    this.deleting.set(true);
    this.api.delete(project.id).pipe(finalize(() => this.deleting.set(false))).subscribe({
      next: () => this.router.navigate(['/office/projects']),
      error: () => undefined,
    });
  }
}
