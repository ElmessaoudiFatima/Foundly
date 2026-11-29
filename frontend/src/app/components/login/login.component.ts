import { Component, inject, OnInit, AfterViewInit, ElementRef, ViewChild, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../services/auth.service';
import { ApiErrorResponse } from '../../models/auth.models';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { LanguageSwitcherComponent } from '../shared/language-switcher.component';
import { TranslationService } from '../../services/translation.service';
import { GoogleSignInService } from '../../services/google-signin.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, LanguageSwitcherComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit, AfterViewInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly i18n = inject(TranslationService);
  private readonly googleSignIn = inject(GoogleSignInService);

  @ViewChild('googleBtnHost') googleBtnHost?: ElementRef<HTMLDivElement>;

  email = '';
  password = '';
  showPassword = false;
  rememberMe = false;
  isLoading = false;
  errorMessage: string | null = null;
  infoMessageKey: string | null = null;
  isForgotLoading = false;

  private googleHostReady = false;

  constructor() {
    effect(() => {
      this.i18n.lang();
      if (this.googleHostReady) this.mountGoogleButton();
    });
  }

  passwordToggleAria(show: boolean): string {
    return this.i18n.t(show ? 'auth.common.hidePassword' : 'auth.common.showPassword');
  }

  displayMessage(message: string | null): string {
    if (!message) return '';
    if (/^[a-z][a-z0-9]*(\.[a-z0-9]+)+$/i.test(message)) return this.i18n.t(message);
    return this.i18n.authApiMessage(message) || message;
  }

  ngOnInit(): void {
    this.email = '';
    this.password = '';
    setTimeout(() => {
      this.email = '';
      this.password = '';
    }, 0);
  }

  ngAfterViewInit(): void {
    this.googleHostReady = true;
    this.mountGoogleButton();
  }

  private mountGoogleButton(): void {
    const host = this.googleBtnHost?.nativeElement;
    if (!host) return;
    this.googleSignIn.renderButton(host, (idToken) => this.onGoogleCredential(idToken), this.i18n.lang(), 'signin');
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  onSubmit(): void {
    this.errorMessage = null;
    this.infoMessageKey = null;

    const trimmedEmail = this.email.trim();
    if (!trimmedEmail) {
      this.errorMessage = 'auth.error.emailRequired';
      return;
    }

    if (!this.password) {
      this.errorMessage = 'auth.error.passwordRequired';
      return;
    }

    this.isLoading = true;

    this.authService.login({ email: trimmedEmail, password: this.password }).subscribe({
      next: (session) => {
        this.isLoading = false;
        this.navigateByRole(session.user.role);
      },
      error: (err: HttpErrorResponse) => this.handleAuthError(err)
    });
  }

  forgotPassword(): void {
    this.errorMessage = null;
    this.infoMessageKey = null;

    const trimmedEmail = this.email.trim();
    if (!trimmedEmail) {
      this.errorMessage = 'auth.forgotPassword.emailRequired';
      return;
    }

    this.isForgotLoading = true;
    this.authService.forgotPassword({ email: trimmedEmail }).subscribe({
      next: () => {
        this.isForgotLoading = false;
        this.infoMessageKey = 'auth.forgotPassword.sent';
      },
      error: (err: HttpErrorResponse) => {
        this.isForgotLoading = false;
        if (err.status === 0) {
          this.errorMessage = 'auth.error.server';
        } else {
          this.errorMessage = 'auth.forgotPassword.error';
        }
      }
    });
  }

  private onGoogleCredential(idToken: string): void {
    this.errorMessage = null;
    this.isLoading = true;
    this.authService.loginWithGoogle({ idToken }).subscribe({
      next: (session) => {
        this.isLoading = false;
        this.navigateByRole(session.user.role);
      },
      error: (err: HttpErrorResponse) => this.handleAuthError(err, true)
    });
  }

  private navigateByRole(role: string): void {
    if (role === 'ADMINISTRATEUR') {
      this.router.navigate(['/admin']);
    } else if (role === 'AGENT') {
      this.router.navigate(['/agent']);
    } else {
      this.router.navigate(['/dashboard']);
    }
  }

  private handleAuthError(err: HttpErrorResponse, google = false): void {
    this.isLoading = false;
    if (err.status === 401) {
      const apiError = err.error as ApiErrorResponse;
      this.errorMessage = apiError?.message
        ? this.i18n.authApiMessage(apiError.message)
        : (google ? 'auth.error.google' : 'auth.error.passwordRequired');
    } else if (err.status === 0) {
      this.errorMessage = 'auth.error.server';
    } else {
      this.errorMessage = err.error?.message ? this.i18n.authApiMessage(err.error.message) : 'auth.error.google';
    }
  }
}