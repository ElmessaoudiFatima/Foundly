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
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: string;
              theme?: string;
              size?: string;
              text?: string;
              width?: number;
              locale?: string;
            }
          ) => void;
        };
      };
    };
  }
}

@Injectable({ providedIn: 'root' })
export class GoogleSignInService {
  private readonly i18n = inject(TranslationService);
  private scriptLoading?: Promise<void>;
  private gsiInitializedForClient = '';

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

  renderButton(container: HTMLElement, onCredential: (idToken: string) => void, locale: 'fr' | 'ar'): void {
    const clientId = environment.googleClientId?.trim() ?? '';
    if (!clientId) {
      const hint = this.i18n.t('auth.google.configHint');
      container.innerHTML = `<p class="google-config-hint">${hint}</p>`;
      return;
    }
    void this.loadScript().then(() => {
      if (this.gsiInitializedForClient !== clientId) {
        window.google!.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => onCredential(response.credential),
        });
        this.gsiInitializedForClient = clientId;
      }
      container.innerHTML = '';
      window.google!.accounts.id.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        width: Math.min(400, container.clientWidth || 360),
        locale: locale === 'ar' ? 'ar' : 'fr',
      });
    });
  }
}