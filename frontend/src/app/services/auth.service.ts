import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, catchError, throwError, of } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  AuthSession,
  GoogleAuthRequest,
  ForgotPasswordRequest,
  LoginRequest,
  MessageResponse,
  RegisterRequest,
  User
} from '../models/auth.models';

const TOKEN_KEY = 'foundly_access_token';
const REFRESH_TOKEN_KEY = 'foundly_refresh_token';
const USER_KEY = 'foundly_user';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly currentUserSignal = signal<User | null>(this.restoreSession());

  readonly currentUser = this.currentUserSignal.asReadonly();
  readonly isAuthenticated = computed(() => !!this.currentUserSignal() && this.hasValidAccessToken());

  register(payload: RegisterRequest): Observable<AuthSession> {
    return this.http
      .post<AuthSession>(`${environment.apiUrl}/auth/register`, payload)
      .pipe(
        tap((session) => this.handleAuthSuccess(session))
      );
  }

  login(payload: LoginRequest): Observable<AuthSession> {
    return this.http
      .post<AuthSession>(`${environment.apiUrl}/auth/login`, payload)
      .pipe(
        tap((session) => this.handleAuthSuccess(session))
      );
  }

  loginWithGoogle(payload: GoogleAuthRequest): Observable<AuthSession> {
    return this.http
      .post<AuthSession>(`${environment.apiUrl}/auth/google`, payload)
      .pipe(tap((session) => this.handleAuthSuccess(session)));
  }

  refresh(): Observable<AuthSession> {
    const refreshToken = this.getRefreshToken();
    if (!refreshToken) {
      this.clearSession();
      return throwError(() => new Error('Aucun jeton de rafraîchissement disponible.'));
    }

    return this.http
      .post<AuthSession>(`${environment.apiUrl}/auth/refresh`, { refreshToken })
      .pipe(
        tap((session) => this.handleAuthSuccess(session)),
        catchError((err) => {
          this.clearSession();
          return throwError(() => err);
        })
      );
  }

  logout(): Observable<void> {
    const token = this.getAccessToken();
    if (!token) {
      this.clearSession();
      this.router.navigate(['/login']);
      return of(void 0);
    }

    return this.http
      .post<void>(`${environment.apiUrl}/auth/logout`, {})
      .pipe(
        tap(() => {
          this.clearSession();
          this.router.navigate(['/login']);
        }),
        catchError(() => {
          // Even if server-side revocation fails, clear client session
          this.clearSession();
          this.router.navigate(['/login']);
          return of(void 0);
        })
      );
  }

  getAccessToken(): string | null {
    return sessionStorage.getItem(TOKEN_KEY);
  }

  getRefreshToken(): string | null {
    return sessionStorage.getItem(REFRESH_TOKEN_KEY);
  }

  forgotPassword(payload: ForgotPasswordRequest): Observable<MessageResponse> {
    return this.http.post<MessageResponse>(`${environment.apiUrl}/auth/forgot-password`, payload);
  }

  private handleAuthSuccess(session: AuthSession): void {
    sessionStorage.setItem(TOKEN_KEY, session.accessToken);
    sessionStorage.setItem(REFRESH_TOKEN_KEY, session.refreshToken);
    sessionStorage.setItem(USER_KEY, JSON.stringify(session.user));
    this.currentUserSignal.set(session.user);
  }

  clearSession(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUserSignal.set(null);
  }

  private restoreSession(): User | null {
    this.clearLegacyStorage();
    const user = this.readStoredUser();
    if (!user || !this.hasValidAccessToken()) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      return null;
    }
    return user;
  }

  private clearLegacyStorage(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  private hasValidAccessToken(): boolean {
    const token = sessionStorage.getItem(TOKEN_KEY);
    if (!token) {
      return false;
    }
    const parts = token.split('.');
    if (parts.length !== 3) {
      return false;
    }
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
      return typeof payload.exp === 'number' && payload.exp * 1000 > Date.now();
    } catch {
      return false;
    }
  }

  private readStoredUser(): User | null {
    const raw = sessionStorage.getItem(USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  }
}
