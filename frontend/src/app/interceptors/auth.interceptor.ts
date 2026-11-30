import {
  HttpInterceptorFn,
  HttpRequest,
  HttpHandlerFn,
  HttpErrorResponse
} from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { catchError, switchMap, throwError, BehaviorSubject, filter, take } from 'rxjs';
import { AuthSession } from '../models/auth.models';

// --- État partagé au niveau du module (singleton pour tout le cycle de vie de l'app) ---
let isRefreshing = false;
const refreshTokenSubject = new BehaviorSubject<string | null>(null);

/**
 * Vérifie si la requête cible un endpoint d'authentification (ne doit pas recevoir de Bearer token
 * et ne doit pas déclencher un auto-refresh en cas de 401).
 */
function isAuthEndpoint(url: string): boolean {
  return (
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/refresh') ||
    url.includes('/auth/logout') ||
    url.includes('/auth/forgot-password') ||
    url.includes('/auth/google')
  );
}

/** Clone la requête en ajoutant l'en-tête Authorization avec le token fourni. */
function addAuthHeader(req: HttpRequest<unknown>, token: string): HttpRequest<unknown> {
  return req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

export const authInterceptor: HttpInterceptorFn = (req: HttpRequest<unknown>, next: HttpHandlerFn) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  // 1. Ajouter le token d'accès courant si disponible et si ce n'est pas un endpoint auth
  const token = authService.getAccessToken();
  const authReq = (token && !isAuthEndpoint(req.url))
    ? addAuthHeader(req, token)
    : req;

  return next(authReq).pipe(
    catchError((error) => {
      // 2. Intercepter uniquement les 401 sur des endpoints non-auth
      if (!(error instanceof HttpErrorResponse) || error.status !== 401 || isAuthEndpoint(req.url)) {
        return throwError(() => error);
      }

      // 3. Un refresh est déjà en cours → mettre la requête en file d'attente
      if (isRefreshing) {
        return refreshTokenSubject.pipe(
          filter((newToken): newToken is string => newToken !== null),
          take(1),
          switchMap((newToken) => next(addAuthHeader(req, newToken)))
        );
      }

      // 4. Lancer le refresh
      isRefreshing = true;
      refreshTokenSubject.next(null); // bloquer les requêtes en attente

      return authService.refresh().pipe(
        switchMap((session: AuthSession) => {
          isRefreshing = false;
          refreshTokenSubject.next(session.accessToken);
          // Rejouer la requête originale avec le nouveau token
          return next(addAuthHeader(req, session.accessToken));
        }),
        catchError((refreshError) => {
          // Le refresh a échoué (refresh token expiré ou révoqué) → déconnexion
          isRefreshing = false;
          refreshTokenSubject.next(null);
          authService.clearSession();
          router.navigate(['/login']);
          return throwError(() => refreshError);
        })
      );
    })
  );
};
