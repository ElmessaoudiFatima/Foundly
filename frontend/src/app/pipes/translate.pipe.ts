import { Pipe, PipeTransform, inject } from '@angular/core';
import { TranslationService } from '../services/translation.service';

@Pipe({ name: 'translate', standalone: true, pure: false })
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(TranslationService);

  transform(key: string | null | undefined, params?: Record<string, string | number>): string {
    if (key == null || key === '') return '';
    this.i18n.lang();
    const direct = this.i18n.t(key, params);
    if (this.i18n.lang() === 'ar' && direct === key) {
      return this.i18n.fr(key);
    }
    return direct;
  }
}