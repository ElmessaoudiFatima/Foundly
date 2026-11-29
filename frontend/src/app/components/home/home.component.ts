import { Component, HostListener, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { TranslationService } from '../../services/translation.service';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { LanguageSwitcherComponent } from '../shared/language-switcher.component';

interface LegalFormView {
  id: string;
  name: string;
  color: string;
  cost: string;
  featured?: boolean;
  points: { key: string; text: string; positive: boolean }[];
}

interface SimulationResult {
  delay: string;
  cost: string;
  steps: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, TranslatePipe, LanguageSwitcherComponent],
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css']
})
export class HomeComponent implements OnInit {
  readonly authService = inject(AuthService);
  private readonly i18n = inject(TranslationService);

  isScrolled = false;
  menuOpen = false;
  openFaq: number | null = null;
  selectedForm = 'sarlau';
  selectedRegion = 'tanger';
  toastMessage = '';
  simulation: SimulationResult = { delay: '', cost: '', steps: '' };

  private readonly legalFormDefs = [
    {
      id: 'ae',
      nameKey: 'home.form.ae',
      color: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
      costKey: 'home.form.ae.cost',
      points: [
        { key: 'home.form.ae.p1', positive: true },
        { key: 'home.form.ae.p2', positive: true },
        { key: 'home.form.ae.p3', positive: true },
        { key: 'home.form.ae.p4', positive: false }
      ]
    },
    {
      id: 'sarlau',
      nameKey: 'home.form.sarlau',
      color: 'linear-gradient(135deg,#1d4ed8,#2563eb)',
      costKey: 'home.form.sarlau.cost',
      featured: true,
      points: [
        { key: 'home.form.sarlau.p1', positive: true },
        { key: 'home.form.sarlau.p2', positive: true },
        { key: 'home.form.sarlau.p3', positive: true },
        { key: 'home.form.sarlau.p4', positive: true }
      ]
    },
    {
      id: 'sarl',
      nameKey: 'home.form.sarl',
      color: 'linear-gradient(135deg,#0891b2,#06b6d4)',
      costKey: 'home.form.sarl.cost',
      points: [
        { key: 'home.form.sarl.p1', positive: true },
        { key: 'home.form.sarl.p2', positive: true },
        { key: 'home.form.sarl.p3', positive: true },
        { key: 'home.form.sarl.p4', positive: false }
      ]
    },
    {
      id: 'sa',
      nameKey: 'home.form.sa',
      color: 'linear-gradient(135deg,#0f766e,#14b8a6)',
      costKey: 'home.form.sa.cost',
      points: [
        { key: 'home.form.sa.p1', positive: true },
        { key: 'home.form.sa.p2', positive: true },
        { key: 'home.form.sa.p3', positive: true },
        { key: 'home.form.sa.p4', positive: false }
      ]
    }
  ] as const;

  private readonly faqKeys = [
    { key: '1', q: 'home.faq.q1', a: 'home.faq.a1' },
    { key: '2', q: 'home.faq.q2', a: 'home.faq.a2' },
    { key: '3', q: 'home.faq.q3', a: 'home.faq.a3' },
    { key: '4', q: 'home.faq.q4', a: 'home.faq.a4' },
    { key: '5', q: 'home.faq.q5', a: 'home.faq.a5' }
  ] as const;

  get legalForms(): LegalFormView[] {
    this.i18n.lang();
    return this.legalFormDefs.map((f) => ({
      id: f.id,
      name: this.i18n.t(f.nameKey),
      color: f.color,
      cost: this.i18n.t(f.costKey),
      featured: 'featured' in f ? f.featured : undefined,
      points: f.points.map((p) => ({
        key: p.key,
        text: this.i18n.t(p.key),
        positive: p.positive
      }))
    }));
  }

  get faqs() {
    this.i18n.lang();
    return this.faqKeys.map((item) => ({
      key: item.key,
      question: this.i18n.t(item.q),
      answer: this.i18n.t(item.a)
    }));
  }

  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.runSimulation();
    });
  }

  ngOnInit(): void {
    this.runSimulation();
  }

  @HostListener('window:scroll')
  updateScrolledState(): void {
    this.isScrolled = window.scrollY > 40;
  }

  toggleMenu(): void {
    this.menuOpen = !this.menuOpen;
  }

  closeMenu(): void {
    this.menuOpen = false;
  }

  toggleFaq(index: number): void {
    this.openFaq = this.openFaq === index ? null : index;
  }

  runSimulation(): void {
    const form = this.selectedForm as 'ae' | 'sarlau' | 'sarl' | 'sa';
    let delay = this.i18n.t(`home.sim.delay.${form}`);
    if (this.selectedRegion === 'tanger') {
      delay = `${delay} ${this.i18n.t('home.sim.delay.tangerNote')}`;
    }
    this.simulation = {
      delay,
      cost: this.i18n.t(`home.sim.cost.${form}`),
      steps: this.i18n.t(`home.sim.steps.${form}`)
    };
  }

  showToast(message: string): void {
    this.toastMessage = message;
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => this.toastMessage = '', 3200);
  }

  logout(): void {
    this.authService.logout().subscribe();
  }
}