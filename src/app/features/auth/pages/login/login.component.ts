import { NgTemplateOutlet } from '@angular/common';
import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';

import { InvalidCredentialsError } from '../../../../core/auth/models/auth.models';
import { AuthService } from '../../../../core/auth/services/auth.service';
import { ApiException } from '../../../../../nswag/api-client';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [NgTemplateOutlet, ReactiveFormsModule, TranslateModule],
  templateUrl: './login.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** True while a login request is in flight. */
  readonly loading = signal(false);
  /** Field errors only show once the user has tried to submit. */
  readonly submitted = signal(false);
  readonly passwordVisible = signal(false);
  /** The backend refused the username/password pair, so both fields are marked. */
  readonly wrongCredentials = signal(false);
  /** Translation key, or the backend's own message (the translate pipe leaves that as is). */
  readonly errorMessage = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/\S/)]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    rememberMe: [false],
  });

  get username() {
    return this.form.controls.username;
  }

  get password() {
    return this.form.controls.password;
  }

  usernameInvalid(): boolean {
    return this.wrongCredentials() || (this.submitted() && this.username.invalid);
  }

  passwordInvalid(): boolean {
    return this.wrongCredentials() || (this.submitted() && this.password.invalid);
  }

  clearError(): void {
    this.errorMessage.set(null);
    this.wrongCredentials.set(false);
  }

  onSubmit(): void {
    if (this.loading()) {
      return;
    }

    this.clearError();
    this.submitted.set(true);

    if (this.form.invalid) {
      return;
    }

    this.loading.set(true);
    const { username, password, rememberMe } = this.form.getRawValue();

    this.authService.login({ username, password, rememberMe }).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl(this.resolveReturnUrl());
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.showError(error);
      },
    });
  }

  private showError(error: unknown): void {
    if (error instanceof InvalidCredentialsError) {
      this.wrongCredentials.set(true);
      this.errorMessage.set('auth.errors.invalidCredentials');
      return;
    }

    // An ApiException here means no usable answer (server down, no network);
    // its message is generic English text, so show a translated one instead.
    const refused = error instanceof Error && !(error instanceof ApiException);
    this.errorMessage.set(refused ? error.message : 'auth.errors.loginFailed');
  }

  private resolveReturnUrl(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    // Guard against open-redirects: only allow in-app paths.
    if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')) {
      return returnUrl;
    }
    return '/dashboard';
  }
}
