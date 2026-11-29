import { Injectable, signal } from '@angular/core';
import { MESSAGES_FR } from '../i18n/messages.fr';
import { MESSAGES_AR } from '../i18n/messages.ar';
import { FR_AR_LITERAL } from '../i18n/fr-ar-literal';

export type AppLanguage = 'fr' | 'ar';

const STORAGE_KEY = 'foundly_lang';

@Injectable({ providedIn: 'root' })
export class TranslationService {
  private readonly langSignal = signal<AppLanguage>(this.readStored());

  readonly lang = this.langSignal.asReadonly();

  constructor() {
    this.applyDocumentAttributes(this.langSignal());
  }

  setLanguage(lang: AppLanguage): void {
    this.langSignal.set(lang);
    localStorage.setItem(STORAGE_KEY, lang);
    this.applyDocumentAttributes(lang);
  }

  t(key: string, params?: Record<string, string | number>): string {
    const lang = this.langSignal();
    const bundle = lang === 'ar' ? MESSAGES_AR : MESSAGES_FR;
    let value = bundle[key] ?? MESSAGES_FR[key] ?? key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return value;
  }

  private readStored(): AppLanguage {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'ar' ? 'ar' : 'fr';
  }

  private applyDocumentAttributes(lang: AppLanguage): void {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang === 'ar' ? 'ar' : 'fr';
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.toggle('rtl-layout', lang === 'ar');
  }

  /** Libellé FR littéral (API, listes) → arabe si besoin */
  fr(text: string | null | undefined): string {
    if (text == null || text === '') return '';
    if (this.langSignal() === 'fr') return text;
    const trimmed = text.trim();
    const fromBundle = MESSAGES_AR[trimmed];
    if (fromBundle && fromBundle !== trimmed) return fromBundle;
    const fromLiteral = FR_AR_LITERAL[trimmed];
    if (fromLiteral && fromLiteral !== trimmed) return fromLiteral;
    return this.translateEntrepreneurPatterns(text);
  }

  /** Notifications / messages API avec paramètres dynamiques */
  private translateEntrepreneurPatterns(text: string): string {
    if (this.langSignal() === 'fr') return text;
    const exact: Record<string, string> = {
      'Dossier soumis avec succès': 'تم إرسال الملف بنجاح',
      'Paiement confirmé': 'تم تأكيد الدفع',
      'Dossier créé avec succès': 'تم إنشاء الملف بنجاح',
      'Félicitations ! Dossier finalisé': 'تهانينا! اكتمل الملف',
      'Action requise : Dossier à corriger': 'إجراء مطلوب: ملف للتصحيح',
      'Corrections envoyées': 'تم إرسال التصحيحات',
    };
    if (exact[text.trim()]) return exact[text.trim()];

    let m = text.match(/^Étape validée : (.+)$/i);
    if (m) return `مرحلة مُصادَق عليها: ${this.fr(m[1])}`;

    m = text.match(/^Votre dossier ([A-Z0-9-]+) est maintenant en cours d'instruction administrative\.$/i);
    if (m) return `ملفكم ${m[1]} قيد المعالجة الإدارية الآن.`;

    m = text.match(/^Le règlement simulé de ([\d.,]+) MAD a été validé\. Réf : (.+)$/i);
    if (m) return `تمت مصادقة الدفع المحاكى بمبلغ ${m[1]} درهم. المرجع: ${m[2]}`;

    m = text.match(
      /^Votre dossier ([A-Z0-9-]+) a été initialisé\. Complétez votre checklist documentaire pour le soumettre\.$/i
    );
    if (m) return `تم تهيئة ملفكم ${m[1]}. أكملوا قائمة الوثائق قبل التقديم.`;

    m = text.match(/^Votre entreprise (.+) est officiellement immatriculée au Maroc\.$/i);
    if (m) return `مؤسستكم ${m[1]} مسجّلة رسمياً في المغرب.`;

    m = text.match(/^Votre dossier avance ! Nouvelle étape en cours : (.+)$/i);
    if (m) return `ملفكم يتقدّم! المرحلة الجارية: ${this.fr(m[1])}`;

    m = text.match(
      /^L'étape (.+?) nécessite des corrections : « (.+?) »\. Veuillez modifier vos documents et soumettre à nouveau\.$/i
    );
    if (m) return `المرحلة ${this.fr(m[1])} تحتاج تصحيحات: « ${m[2]} ». عدّلوا الوثائق وأعيدوا الإرسال.`;

    m = text.match(
      /^Votre dossier a été re-soumis avec succès\. Le traitement reprend à l'étape en cours\.$/i
    );
    if (m) return 'أُعيد إرسال ملفكم بنجاح. تستأنف المعالجة عند المرحلة الجارية.';

    m = text.match(/^Une SARL-AU requiert exactement 1 associé unique actif \(actuellement : (\d+)\)\.$/);
    if (m) return `شركة الشخص الواحد تتطلب مساهماً واحداً نشطاً بالضبط (حالياً: ${m[1]}).`;

    m = text.match(/^Une SARL requiert au minimum 2 associés fondateurs actifs \(actuellement : (\d+)\)\.$/);
    if (m) return `الشركة ذات المسؤولية المحدودة تتطلب مساهمَين مؤسسين على الأقل (حالياً: ${m[1]}).`;

    m = text.match(/^Une SARL ne peut pas dépasser 50 associés fondateurs \(actuellement : (\d+)\)\.$/);
    if (m) return `لا يمكن أن يتجاوز عدد المساهمين 50 (حالياً: ${m[1]}).`;

    m = text.match(/^Le capital social \(([\d.,]+) MAD\) doit être un multiple exact de la valeur nominale des parts \(([\d.,]+) MAD\)\.$/);
    if (m) return `رأس المال (${m[1]} درهم) يجب أن يكون مضاعفاً دقيقاً للقيمة الاسمية (${m[2]} درهم).`;

    m = text.match(/^Le capital \(([\d.,]+) MAD\) doit être un multiple exact de la valeur nominale \(([\d.,]+) MAD\)\.$/);
    if (m) return `رأس المال (${m[1]} درهم) يجب أن يكون مضاعفاً دقيقاً للقيمة الاسمية (${m[2]} درهم).`;

    m = text.match(/^L’associé (.+) doit détenir au moins une part sociale\.$/);
    if (m) return `يجب أن يملك المساهم ${m[1]} حصة واحدة على الأقل.`;

    m = text.match(/^Il reste ([\d.,]+) part\(s\) sociale\(s\) non attribuée\(s\) \(([\d.,]+) MAD\)\.$/);
    if (m) return `تبقى ${m[1]} حصة غير موزعة (${m[2]} درهم).`;

    m = text.match(/^Les parts attribuées \(([\d.,]+)\) dépassent le total prévu \(([\d.,]+)\) de ([\d.,]+) part\(s\)\.$/);
    if (m) return `الحصص الموزعة (${m[1]}) تتجاوز الإجمالي (${m[2]}) بـ ${m[3]} حصة.`;

    m = text.match(/^Le montant total des apports dépasse le capital social de ([\d.,]+) MAD\.$/);
    if (m) return `مجموع المساهمات يتجاوز رأس المال بـ ${m[1]} درهم.`;

    m = text.match(/^La somme des parts réparties \(([\d.,]+)\) doit être exactement égale au nombre total de parts \(([\d.,]+)\)\. Il reste ([\d.,]+) part\(s\) à attribuer\.$/);
    if (m) return `مجموع الحصص (${m[1]}) يجب أن يساوي إجمالي الحصص (${m[2]}). تبقى ${m[3]} حصة.`;

    m = text.match(/^La somme des apports \(([\d.,]+) MAD\) doit être égale au capital social \(([\d.,]+) MAD\)\.$/);
    if (m) return `مجموع المساهمات (${m[1]} درهم) يجب أن يساوي رأس المال (${m[2]} درهم).`;

    m = text.match(/^Le gérant associé (.+) doit correspondre à un associé actif du dossier\.$/);
    if (m) return `المدير المساهم ${m[1]} يجب أن يطابق مساهماً نشطاً في الملف.`;

    m = text.match(/^(\d+) pièce\(s\) obligatoire\(s\) restent à déposer avant la soumission\.$/);
    if (m) return `تبقى ${m[1]} وثيقة إلزامية قبل التقديم.`;

    m = text.match(/^Un associé avec la pièce d'identité (.+) existe déjà\.$/);
    if (m) return `مساهم بهذه الوثيقة (${m[1]}) موجود مسبقاً.`;

    m = text.match(/^Un gérant actif avec le CIN\/Passeport (.+) est déjà désigné\.$/);
    if (m) return `مدير نشط بهذه الوثيقة (${m[1]}) معيَّن مسبقاً.`;

    return text;
  }

  /** Textes dynamiques admin (KPI API, libellés mois, etc.) */
  adminDynamic(text: string | null | undefined, params?: Record<string, string | number>): string {
    if (text == null || text === '' || text === '—') return text ?? '';
    let value = this.t(text.trim(), params);
    if (this.lang() === 'ar' && value === text.trim()) {
      value = this.translateAdminPatterns(text);
    }
    return value;
  }

  private translateAdminPatterns(text: string): string {
    let s = text;
    const reps: [RegExp, string][] = [
      [/(\d+)\s+dossier\(s\)\s+à\s+corriger/gi, '$1 ملف(ات) للتصحيح'],
      [/Moyenne sur\s+(\d+)\s+dossier\(s\)\s+finalisé\(s\)/gi, 'متوسط $1 ملف(ات) مُنجز(ة)'],
      [/(\+?[\d,.]+)\s+sur les 30 derniers jours/gi, '$1 خلال آخر 30 يوماً'],
      [/(\+?[\d,.]+)\s+vs mois précédent/gi, '$1 مقارنة بالشهر السابق'],
      [/([\d,.]+)\s*%\s*du total/gi, '$1% من الإجمالي'],
      [/Aucun finalisé sur les 30 derniers jours/gi, 'لا ملف مُنجز خلال آخر 30 يوماً'],
      [/\bdossiers\b/gi, 'ملفات'],
      [/\betapes\b/gi, 'مراحل'],
      [/Modifié le/gi, 'آخر تعديل'],
      [/étapes/gi, 'مراحل'],
    ];
    for (const [re, repl] of reps) {
      s = s.replace(re, repl);
    }
    const months: Record<string, string> = {
      janv: 'يناير', févr: 'فبراير', mars: 'مارس', avr: 'أبريل', mai: 'ماي', juin: 'يونيو',
      juil: 'يوليوز', août: 'غشت', sept: 'شتنبر', oct: 'أكتوبر', nov: 'نونبر', déc: 'دجنبر',
    };
    for (const [fr, ar] of Object.entries(months)) {
      s = s.replace(new RegExp(fr, 'gi'), ar);
    }
    return s;
  }

  formatDateLocale(date: Date, options?: Intl.DateTimeFormatOptions): string {
    const locale = this.lang() === 'ar' ? 'ar-MA' : 'fr-FR';
    return new Intl.DateTimeFormat(locale, options ?? { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  }

  /** Messages d’erreur renvoyés par l’API auth (français) → clé i18n */
  authApiMessage(message: string | undefined | null): string {
    if (!message) return '';
    const map: Record<string, string> = {
      'Jeton Google invalide ou expiré.': 'auth.error.googleInvalid',
      'Votre adresse e-mail Google doit être vérifiée.': 'auth.error.googleEmailUnverified',
      'Ce compte est associé à Google. Utilisez le bouton « Continuer avec Google ».': 'auth.error.googleUsePasswordAccount',
      'Une erreur interne est survenue. Veuillez réessayer.': 'auth.error.internal',
    };
    const key = map[message.trim()];
    return key ? this.t(key) : this.fr(message);
  }
}