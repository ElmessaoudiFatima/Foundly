import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService, AppLanguage } from '../../services/translation.service';
import { TranslatePipe } from '../../pipes/translate.pipe';

@Component({
  selector: 'app-language-switcher',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  template: `
    <div class="lang-switcher" role="group" [attr.aria-label]="'Language'">
      <button
        type="button"
        class="lang-btn"
        [class.active]="i18n.lang() === 'fr'"
        (click)="setLang('fr')"
      >{{ 'lang.fr' | translate }}</button>
      <button
        type="button"
        class="lang-btn"
        [class.active]="i18n.lang() === 'ar'"
        (click)="setLang('ar')"
      >{{ 'lang.ar' | translate }}</button>
    </div>
  `,
  styles: [`
    :host {
      display: inline-flex;
      max-width: 100%;
    }
    .lang-switcher {
      display: inline-flex;
      flex-wrap: wrap;
      max-width: 100%;
      gap: 4px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(31, 56, 100, 0.08);
      border: 1px solid rgba(31, 56, 100, 0.12);
    }
    .lang-btn {
      border: none;
      background: transparent;
      color: #1f3864;
      font-size: 0.72rem;
      font-weight: 600;
      padding: 5px 10px;
      border-radius: 999px;
      cursor: pointer;
      line-height: 1.2;
    }
    .lang-btn.active {
      background: #1f3864;
      color: #fff;
    }
    :host-context(.rtl-layout) .lang-btn {
      font-family: 'Segoe UI', Tahoma, sans-serif;
    }
  `]
})
export class LanguageSwitcherComponent {
  readonly i18n = inject(TranslationService);

  setLang(lang: AppLanguage): void {
    this.i18n.setLanguage(lang);
  }
}