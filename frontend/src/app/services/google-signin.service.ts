import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { TranslationService } from './translation.service';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            context?: 'signin' | 'signup' | 'use';
            ux_mode?: 'popup' | 'redirect';
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            itp_support?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: string;
              theme?: string;
              size?: string;
              text?: 'signin_with' | 'signup_with' | 'continue_with';
              shape?: string;
              logo_alignment?: string;
              width?: number;
              locale?: string;
            }
          ) => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

@Injectable({ providedIn: 'root' })
export class GoogleSignInService {
  private readonly i18n = inject(TranslationService);
  private scriptLoading?: Promise<void>;

  loadScript(): Promise<void> {
    if (window.google?.accounts?.id) {
      return Promise.resolve();
    }
    if (this.scriptLoading) {
      return this.scriptLoading;
    }
    this.scriptLoading = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-foundly-gsi]');
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject());
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset['foundlyGsi'] = 'true';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Impossible de charger Google Sign-In'));
      document.head.appendChild(script);
    });
    return this.scriptLoading;
  }

  renderButton(
    container: HTMLElement,
    onCredential: (idToken: string) => void,
    locale: 'fr' | 'ar',
    mode: 'signin' | 'signup'
  ): void {
    const clientId = environment.googleClientId?.trim() ?? '';
    if (!clientId) {
      const hint = this.i18n.t('auth.google.configHint');
      container.innerHTML = `<p class="google-config-hint">${hint}</p>`;
      return;
    }
    void this.loadScript().then(() => {
      const googleId = window.google?.accounts?.id;
      if (!googleId) return;
      googleId.initialize({
        client_id: clientId,
        context: mode === 'signup' ? 'signup' : 'signin',
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
        itp_support: true,
        callback: (response) => {
          if (response.credential) onCredential(response.credential);
        },
      });
      googleId.disableAutoSelect?.();
      container.innerHTML = '';
      const width = Math.max(280, Math.min(400, container.clientWidth || 360));
      googleId.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        logo_alignment: 'left',
        text: mode === 'signup' ? 'signup_with' : 'signin_with',
        width,
        locale: locale === 'ar' ? 'ar' : 'fr',
      });
    });
  }
}