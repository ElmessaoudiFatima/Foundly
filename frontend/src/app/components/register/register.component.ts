import { Component, inject, AfterViewInit, ViewChild, ElementRef, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../services/auth.service';
import { ApiErrorResponse, RegisterRequest } from '../../models/auth.models';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { LanguageSwitcherComponent } from '../shared/language-switcher.component';
import { TranslationService } from '../../services/translation.service';
import { GoogleSignInService } from '../../services/google-signin.service';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, LanguageSwitcherComponent],
  templateUrl: './register.component.html',
  styleUrls: ['./register.component.css']
})
export class RegisterComponent implements AfterViewInit {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  readonly i18n = inject(TranslationService);
  private readonly googleSignIn = inject(GoogleSignInService);

  @ViewChild('googleBtnHost') googleBtnHost?: ElementRef<HTMLDivElement>;

  firstName = '';
  lastName = '';
  email = '';
  phone = '';
  cin = '';
  password = '';
  confirmPassword = '';

  acceptTerms = false;
  showPassword = false;
  showConfirmPassword = false;
  isLoading = false;

  errorMessage: string | null = null;
  fieldErrors: Record<string, string> = {};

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

  displayFieldError(message: string | undefined): string {
    if (!message) return '';
    return /^[a-z][a-z0-9]*(\.[a-z0-9]+)+$/i.test(message) ? this.i18n.t(message) : message;
  }

  togglePassword(): void {
    this.showPassword = !this.showPassword;
  }

  toggleConfirmPassword(): void {
    this.showConfirmPassword = !this.showConfirmPassword;
  }

  ngAfterViewInit(): void {
    this.googleHostReady = true;
    this.mountGoogleButton();
  }

  private mountGoogleButton(): void {
    const host = this.googleBtnHost?.nativeElement;
    if (!host) return;
    this.googleSignIn.renderButton(host, (idToken) => this.onGoogleCredential(idToken), this.i18n.lang(), 'signup');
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

  private onGoogleCredential(idToken: string): void {
    this.errorMessage = null;
    this.isLoading = true;
    this.authService.loginWithGoogle({ idToken }).subscribe({
      next: (session) => {
        this.isLoading = false;
        this.navigateByRole(session.user.role);
      },
      error: (err: HttpErrorResponse) => {
        this.isLoading = false;
        this.errorMessage = err.error?.message ? this.i18n.authApiMessage(err.error.message) : 'auth.error.google';
      }
    });
  }

  get isPasswordLongEnough(): boolean {
    return this.password.length >= 12;
  }

  get doPasswordsMatch(): boolean {
    return this.password !== '' && this.password === this.confirmPassword;
  }

  onSubmit(): void {
    this.errorMessage = null;
    this.fieldErrors = {};

    const cleanFirstName = this.firstName.trim();
    const cleanLastName = this.lastName.trim();
    const cleanEmail = this.email.trim();
    const cleanCin = this.cin.trim().toUpperCase();
    const cleanPhone = this.phone.trim();

    if (!cleanFirstName) {
      this.fieldErrors['firstName'] = 'auth.register.error.firstNameRequired';
    }
    if (!cleanLastName) {
      this.fieldErrors['lastName'] = 'auth.register.error.lastNameRequired';
    }
    if (!cleanEmail) {
      this.fieldErrors['email'] = 'auth.register.error.emailRequired';
    }
    if (!cleanCin) {
      this.fieldErrors['cin'] = 'auth.register.error.cinRequired';
    } else if (cleanCin.length < 4) {
      this.fieldErrors['cin'] = 'auth.register.error.cinShort';
    }
    if (!cleanPhone) {
      this.fieldErrors['phone'] = 'auth.register.error.phoneRequired';
    } else if (cleanPhone.length < 8) {
      this.fieldErrors['phone'] = 'auth.register.error.phoneShort';
    }
    if (!this.password) {
      this.fieldErrors['password'] = 'auth.register.error.passwordRequired';
    } else if (this.password.length < 12) {
      this.fieldErrors['password'] = 'auth.register.error.passwordShort';
    }
    if (this.password !== this.confirmPassword) {
      this.fieldErrors['confirmPassword'] = 'auth.register.error.passwordMismatch';
    }
    if (!this.acceptTerms) {
      this.errorMessage = 'auth.register.error.terms';
      return;
    }

    if (Object.keys(this.fieldErrors).length > 0) {
      this.errorMessage = 'auth.register.error.form';
      return;
    }

    this.isLoading = true;

    const payload: RegisterRequest = {
      firstName: cleanFirstName,
      lastName: cleanLastName,
      email: cleanEmail,
      password: this.password,
      cin: cleanCin,
      phone: cleanPhone
    };

    this.authService.register(payload).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err: HttpErrorResponse) => {
        this.isLoading = false;
        if (err.status === 409) {
          this.errorMessage = 'auth.register.error.emailUsed';
          this.fieldErrors['email'] = 'auth.register.error.emailField';
        } else if (err.status === 422) {
          const apiError = err.error as ApiErrorResponse;
          this.errorMessage = apiError?.message ? this.i18n.fr(apiError.message) : 'auth.register.error.invalid';
          if (apiError?.fieldErrors) {
            for (const fe of apiError.fieldErrors) {
              this.fieldErrors[fe.field] = this.i18n.fr(fe.message);
            }
          }
        } else if (err.status === 0) {
          this.errorMessage = 'auth.error.server';
        } else {
          this.errorMessage = err.error?.message || 'auth.register.error.generic';
        }
      }
    });
  }
}