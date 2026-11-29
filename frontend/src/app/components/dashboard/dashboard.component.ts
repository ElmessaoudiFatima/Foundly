import { Component, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import { DossierService } from '../../services/dossier.service';
import { DocumentService } from '../../services/document.service';
import { PaymentService } from '../../services/payment.service';
import { NotificationService } from '../../services/notification.service';
import {
  Associe, AuditEvent, ChecklistItem, DossierDetail, DossierPayload, DossierStatus, DossierSummary,
  Gerant, LegalFormCode, ModeNominationGerant, NotificationItem, Payment, PaymentConfirmation, StepTracking
} from '../../models/entrepreneur.models';
import { AssociesManagerComponent } from './associes-manager.component';
import { GerantsManagerComponent } from './gerants-manager.component';
import { TranslatePipe } from '../../pipes/translate.pipe';
import { LanguageSwitcherComponent } from '../shared/language-switcher.component';
import { TranslationService } from '../../services/translation.service';
import {
  isCapitalDivisibleByNominal,
  computeTotalParts,
  computeApport,
  computePourcentageDetention,
  summarizeCapitalDistribution
} from '../../utils/capital-math.utils';

type DashboardView = 'list' | 'detail';
type WizardMode = 'create' | 'edit';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, AssociesManagerComponent, GerantsManagerComponent, TranslatePipe, LanguageSwitcherComponent],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css']
})
export class DashboardComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly i18n = inject(TranslationService);
  private readonly dossierService = inject(DossierService);
  private readonly documentService = inject(DocumentService);
  private readonly paymentService = inject(PaymentService);
  private readonly notificationService = inject(NotificationService);

  readonly user = this.authService.currentUser;
  private readonly legalFormDefs: { code: LegalFormCode; titleKey: string; summaryKey: string }[] = [
    { code: 'AUTO_ENTREPRENEUR', titleKey: 'dash.form.auto.title', summaryKey: 'dash.form.auto.summary' },
    { code: 'SARL_AU', titleKey: 'dash.form.sarl_au.title', summaryKey: 'dash.form.sarl_au.summary' },
    { code: 'SARL', titleKey: 'dash.form.sarl.title', summaryKey: 'dash.form.sarl.summary' },
    { code: 'SA', titleKey: 'dash.form.sa.title', summaryKey: 'dash.form.sa.summary' }
  ];

  get legalForms(): { code: LegalFormCode; title: string; summary: string }[] {
    this.i18n.lang();
    return this.legalFormDefs.map((f) => ({
      code: f.code,
      title: this.i18n.t(f.titleKey),
      summary: this.i18n.t(f.summaryKey)
    }));
  }

  private readonly workflowPreviewsFr: Record<LegalFormCode, { title: string; rule: string; steps: string[] }> = {
    AUTO_ENTREPRENEUR: {
      title: 'dash.wf.auto.title',
      rule: 'dash.wf.auto.rule',
      steps: ['Éligibilité au statut', 'Dépôt du formulaire RNAE', 'Contrôle de conformité', 'Attribution de la carte et de l’identifiant']
    },
    SARL_AU: {
      title: 'dash.wf.corp.title',
      rule: 'dash.wf.corp.rule',
      steps: ['Certificat négatif OMPIC', 'Statuts signés', 'Blocage du capital si requis', 'Dépôt et contrôle CRI', 'Registre de Commerce', 'Identifiant fiscal', 'Affiliation CNSS', 'Publication légale']
    },
    SARL: {
      title: 'dash.wf.corp.title',
      rule: 'dash.wf.corp.rule',
      steps: ['Certificat négatif OMPIC', 'Statuts signés', 'Blocage du capital si requis', 'Dépôt et contrôle CRI', 'Registre de Commerce', 'Identifiant fiscal', 'Affiliation CNSS', 'Publication légale']
    },
    SA: {
      title: 'dash.wf.corp.title',
      rule: 'dash.wf.sa.rule',
      steps: ['Certificat négatif OMPIC', 'Statuts signés', 'Blocage du capital', 'Dépôt et contrôle CRI', 'Registre de Commerce', 'Identifiant fiscal', 'Affiliation CNSS', 'Publication légale']
    }
  };

  get workflowPreviews(): Record<LegalFormCode, { title: string; rule: string; steps: string[] }> {
    this.i18n.lang();
    const out = {} as Record<LegalFormCode, { title: string; rule: string; steps: string[] }>;
    for (const code of Object.keys(this.workflowPreviewsFr) as LegalFormCode[]) {
      const p = this.workflowPreviewsFr[code];
      out[code] = {
        title: this.i18n.t(p.title),
        rule: this.i18n.t(p.rule),
        steps: p.steps.map((s) => this.i18n.fr(s))
      };
    }
    return out;
  }

  readonly regions = [
    'Tanger-Tétouan-Al Hoceïma', 'Casablanca-Settat', 'Rabat-Salé-Kénitra', 'Marrakech-Safi',
    'Fès-Meknès', 'Souss-Massa', 'Oriental', 'Béni Mellal-Khénifra', 'Drâa-Tafilalet',
    'Guelmim-Oued Noun', 'Laâyoune-Sakia El Hamra', 'Dakhla-Oued Ed-Dahab'
  ];

  view: DashboardView = 'list';
  dossiers: DossierSummary[] = [];
  dossierStatusFilter: DossierStatus | 'ALL' = 'ALL';
  dossierPage = 0;
  dossierTotalPages = 1;
  dossierTotalElements = 0;
  readonly dossierPageSize = 8;
  isLoadingDossiers = false;

  selectedDossier: DossierDetail | null = null;
  private selectedDossierSource: DossierDetail | null = null;
  checklist: ChecklistItem[] = [];
  private checklistSource: ChecklistItem[] = [];
  auditEvents: AuditEvent[] = [];
  private auditEventsSource: AuditEvent[] = [];
  payments: Payment[] = [];
  isLoadingDetail = false;
  isLoadingChecklist = false;
  isLoadingAudit = false;

  isWizardOpen = false;
  wizardMode: WizardMode = 'create';
  wizardStep = 1;
  isSavingDossier = false;
  formError = '';
  editingDossierId: string | null = null;
  dossierForm: DossierPayload = this.emptyDossierForm();

  uploadTarget: ChecklistItem | null = null;
  uploadFile: File | null = null;
  uploadNote = '';
  uploadError = '';
  isUploading = false;
  documentToDelete: ChecklistItem | null = null;
  isDeletingDocument = false;

  isPaymentModalOpen = false;
  paymentToConfirm: Payment | null = null;
  paymentStep: StepTracking | null = null;
  paymentForm: PaymentConfirmation = this.emptyPaymentForm();
  paymentError = '';
  isStartingPayment = false;
  isConfirmingPayment = false;

  isNotificationsOpen = false;
  notifications: NotificationItem[] = [];
  private notificationsSource: NotificationItem[] = [];
  unreadCount = 0;
  isLoadingNotifications = false;

  isLoggingOut = false;
  isSubmitting = false;
  toastMessage = '';
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    effect(() => {
      this.i18n.lang();
      this.applyLocalization();
    });
  }

  ngOnInit(): void {
    this.loadDossiers();
    this.loadNotifications();
  }

  get userInitials(): string {
    const first = this.user()?.firstName?.charAt(0) ?? 'E';
    const last = this.user()?.lastName?.charAt(0) ?? 'N';
    return `${first}${last}`.toUpperCase();
  }

  get editableDossier(): boolean {
    return this.selectedDossier?.status === 'BROUILLON' || this.selectedDossier?.status === 'A_CORRIGER';
  }

  get requiredDocumentsComplete(): boolean {
    return this.checklist.filter(item => item.required).every(item => item.submitted);
  }

  get pendingDocumentsCount(): number {
    return this.checklist.filter(item => item.required && !item.submitted).length;
  }

  get isCompanyDossier(): boolean {
    return this.selectedDossier?.legalFormCode !== 'AUTO_ENTREPRENEUR';
  }

  get canGenerateStatuts(): boolean {
    return this.editableDossier && this.isCompanyDossier && !this.isDocumentSubmitted('STATUTS_SIGNES');
  }

  get canGenerateFormulaireCri(): boolean {
    return this.editableDossier && this.isCompanyDossier && !this.isDocumentSubmitted('FORMULAIRE_UNIQUE');
  }

  get paymentRequiredBeforeSubmission(): StepTracking | null {
    if (!this.selectedDossier || this.selectedDossier.status !== 'BROUILLON') return null;
    return this.selectedDossier.steps.find(step => step.status === 'EN_COURS' && step.paymentRequired && !this.hasConfirmedPayment(step.id)) ?? null;
  }

  get shownActionableCount(): number {
    return this.dossiers.filter(dossier => dossier.status === 'BROUILLON' || dossier.status === 'A_CORRIGER').length;
  }

  get shownFinalizedCount(): number {
    return this.dossiers.filter(dossier => dossier.status === 'FINALISE').length;
  }

  get draftLabel(): string {
    this.i18n.lang();
    if (this.wizardMode === 'create') {
      return this.i18n.t('dash.wizard.newDossier');
    }
    const ref = this.selectedDossier?.reference ?? this.i18n.fr('le dossier');
    return `${this.i18n.t('dash.detail.edit')} ${ref}`;
  }

  get canChangeLegalForm(): boolean {
    return this.wizardMode === 'create' || this.selectedDossier?.status === 'BROUILLON';
  }

  get isAutoEntrepreneur(): boolean {
    return this.dossierForm.legalFormCode === 'AUTO_ENTREPRENEUR';
  }

  get selectedWorkflowPreview(): { title: string; rule: string; steps: string[] } {
    return this.workflowPreviews[this.dossierForm.legalFormCode];
  }

  get capitalRuleHint(): string {
    this.i18n.lang();
    if (this.dossierForm.legalFormCode === 'AUTO_ENTREPRENEUR') {
      return this.i18n.fr('Aucun capital social ni attestation bancaire ne sont requis pour ce statut.');
    }
    if (this.dossierForm.legalFormCode === 'SA') {
      return this.i18n.fr('Le blocage du capital est obligatoire pour une SA. Un minimum indicatif de 300 000 DH est recommandé par la fiche de la plateforme.');
    }
    return this.i18n.fr('Le blocage du capital est requis uniquement si le capital dépasse 100 000 DH.');
  }

  get maxWizardSteps(): number {
    return this.isAutoEntrepreneur ? 3 : 5;
  }

  get activeAssocies(): Associe[] {
    return (this.dossierForm.associes || []).filter(a => a.actif !== false);
  }

  get activeGerants(): Gerant[] {
    return (this.dossierForm.gerants || []).filter(g => g.actif !== false);
  }

  get totalPartsAttendu(): number {
    return computeTotalParts(
      this.dossierForm.capitalAmountMad,
      this.dossierForm.valeurNominalePart || 100
    );
  }

  getAssociePct(a: Associe): string {
    return computePourcentageDetention(a.nombreParts, this.totalPartsAttendu);
  }

  get totalPartsAttribuees(): number {
    return this.activeAssocies.reduce((sum, a) => sum + (Number(a.nombreParts) || 0), 0);
  }

  get totalApportsAttribues(): number {
    return this.activeAssocies.reduce((sum, a) => sum + (Number(a.montantApport) || 0), 0);
  }

  get selectedDossierActiveAssocies(): Associe[] {
    return (this.selectedDossier?.associes || []).filter(a => a.actif !== false);
  }

  get selectedDossierActiveGerants(): Gerant[] {
    return (this.selectedDossier?.gerants || []).filter(g => g.actif !== false);
  }

  loadDossiers(): void {
    this.isLoadingDossiers = true;
    this.dossierService.getMyDossiers(this.dossierStatusFilter, this.dossierPage, this.dossierPageSize).subscribe({
      next: (response) => {
        this.dossiers = response.items ?? [];
        this.dossierTotalElements = response.totalElements ?? 0;
        this.dossierTotalPages = Math.max(response.totalPages ?? 1, 1);
        this.isLoadingDossiers = false;
      },
      error: (error) => {
        this.dossiers = [];
        this.isLoadingDossiers = false;
        this.showToast(this.errorMessage(error, 'Impossible de charger vos dossiers.'));
      }
    });
  }

  changeFilter(): void {
    this.dossierPage = 0;
    this.loadDossiers();
  }

  changePage(delta: number): void {
    const page = this.dossierPage + delta;
    if (page < 0 || page >= this.dossierTotalPages) return;
    this.dossierPage = page;
    this.loadDossiers();
  }

  openDossier(dossierId: string): void {
    this.isLoadingDetail = true;
    this.view = 'detail';
    this.dossierService.getDossier(dossierId).subscribe({
      next: (dossier) => {
        this.selectedDossierSource = dossier;
        this.selectedDossier = this.localizeDossier(dossier);
        this.isLoadingDetail = false;
        this.loadDossierExtras(dossier.id);
      },
      error: (error) => {
        this.isLoadingDetail = false;
        this.view = 'list';
        this.showToast(this.errorMessage(error, 'Impossible d’ouvrir ce dossier.'));
      }
    });
  }

  backToList(): void {
    this.view = 'list';
    this.selectedDossier = null;
    this.selectedDossierSource = null;
    this.checklist = [];
    this.checklistSource = [];
    this.auditEvents = [];
    this.auditEventsSource = [];
    this.payments = [];
    this.loadDossiers();
  }

  private loadDossierExtras(dossierId: string): void {
    this.isLoadingChecklist = true;
    this.dossierService.getChecklist(dossierId).subscribe({
      next: (items) => {
        this.checklistSource = items ?? [];
        this.checklist = this.mapChecklist(this.checklistSource);
        this.isLoadingChecklist = false;
      },
      error: () => { this.checklist = []; this.isLoadingChecklist = false; this.showToast('La checklist documentaire n’a pas pu être chargée.'); }
    });
    this.isLoadingAudit = true;
    this.dossierService.getAuditEvents(dossierId).subscribe({
      next: (response) => {
        this.auditEventsSource = response.items ?? [];
        this.auditEvents = this.mapAuditEvents(this.auditEventsSource);
        this.isLoadingAudit = false;
      },
      error: () => { this.auditEvents = []; this.isLoadingAudit = false; }
    });
    this.paymentService.getPayments(dossierId).subscribe({
      next: (payments) => this.payments = payments ?? [],
      error: () => this.payments = []
    });
  }

  refreshSelectedDossier(): void {
    if (!this.selectedDossier) return;
    this.openDossier(this.selectedDossier.id);
    this.loadDossiers();
  }

  openCreateWizard(): void {
    this.wizardMode = 'create';
    this.editingDossierId = null;
    this.dossierForm = this.emptyDossierForm();
    this.wizardStep = 1;
    this.formError = '';
    this.isWizardOpen = true;
  }

  openEditWizard(): void {
    if (!this.selectedDossier || !this.editableDossier) return;
    const dossier = this.selectedDossier;
    this.wizardMode = 'edit';
    this.editingDossierId = dossier.id;
    this.dossierForm = {
      legalFormCode: dossier.legalFormCode,
      proposedCompanyName: dossier.proposedCompanyName ?? '',
      region: dossier.region ?? '',
      activityDescription: dossier.activityDescription ?? '',
      capitalAmountMad: dossier.capitalAmountMad ?? 0,
      headOfficeAddress: dossier.headOfficeAddress ?? '',
      valeurNominalePart: dossier.valeurNominalePart ?? 100,
      associes: dossier.associes ? JSON.parse(JSON.stringify(dossier.associes)) : [],
      gerants: dossier.gerants ? JSON.parse(JSON.stringify(dossier.gerants)) : []
    };
    // Démarrer sur les informations préremplies ; la forme reste accessible
    // avec « Retour » pour un dossier encore à l'état Brouillon.
    this.wizardStep = 2;
    this.formError = '';
    this.isWizardOpen = true;
  }

  closeWizard(): void {
    if (!this.isSavingDossier) { this.isWizardOpen = false; this.formError = ''; }
  }

  nextWizardStep(): void {
    this.formError = '';
    // Étape 1 : Choix de la forme juridique
    if (this.wizardStep === 1) {
      if (!this.dossierForm.legalFormCode) {
        this.formError = 'Sélectionnez une forme juridique pour continuer.';
        return;
      }
      this.wizardStep = 2;
      return;
    }

    // Étape 2 : Dénomination, région, capital
    if (this.wizardStep === 2) {
      if (!this.dossierForm.proposedCompanyName?.trim()) {
        this.formError = 'Indiquez le nom envisagé pour votre entreprise.';
        return;
      }
      if (!this.dossierForm.region?.trim()) {
        this.formError = 'La région d’implantation est obligatoire.';
        return;
      }
      if (!this.isAutoEntrepreneur) {
        const capital = this.dossierForm.capitalAmountMad;
        if (capital === undefined || capital === null || Number(capital) <= 0) {
          this.formError = 'Le capital social doit être strictement supérieur à zéro pour une société.';
          return;
        }
        const vn = this.dossierForm.valeurNominalePart || 100;
        if (!vn || Number(vn) <= 0) {
          this.formError = 'La valeur nominale d’une part doit être strictement supérieure à zéro (100 MAD par défaut).';
          return;
        }
        // Correction D1 : validation mathématique exacte sans dérive flottante
        if (!isCapitalDivisibleByNominal(capital, vn)) {
          this.formError = `Le capital (${capital} MAD) doit être un multiple exact de la valeur nominale (${vn} MAD).`;
          return;
        }
      }
      this.wizardStep = 3;
      return;
    }

    // Pour l'auto-entrepreneur, l'étape 3 est la dernière étape (vérification)
    if (this.isAutoEntrepreneur) {
      return;
    }

    // Étape 3 : Associés & Répartition du capital (SARL et SARL-AU)
    if (this.wizardStep === 3) {
      const activeAssocies = this.activeAssocies;
      const summary = summarizeCapitalDistribution(
        this.dossierForm.legalFormCode,
        this.dossierForm.capitalAmountMad,
        this.dossierForm.valeurNominalePart || 100,
        activeAssocies
      );

      if (summary.errors.length > 0) {
        this.formError = summary.errors[0];
        return;
      }

      for (const a of activeAssocies) {
        if (!a.nom?.trim() || !a.prenom?.trim()) {
          this.formError = 'Le nom et le prénom de chaque associé sont obligatoires.';
          return;
        }
        if (!a.cinOuPasseport?.trim()) {
          this.formError = 'Le CIN ou passeport de chaque associé est obligatoire.';
          return;
        }
      }

      if (!summary.isComplete) {
        if (summary.partsRestantes > 0) {
          this.formError = `La somme des parts réparties (${summary.sumPartsAttribuees}) doit être exactement égale au nombre total de parts (${summary.totalPartsAttendu}). Il reste ${summary.partsRestantes} part(s) à attribuer.`;
          return;
        }
        if (summary.capitalRestant !== 0) {
          this.formError = `La somme des apports (${summary.sumApportsAttribues} MAD) doit être égale au capital social (${summary.capitalTotal} MAD).`;
          return;
        }
      }

      this.wizardStep = 4;
      return;
    }

    // Étape 4 : Gérance (SARL et SARL-AU)
    if (this.wizardStep === 4) {
      const activeGerants = this.activeGerants;
      if (activeGerants.length === 0) {
        this.formError = 'Désignez au moins un gérant actif pour diriger la société.';
        return;
      }

      for (const g of activeGerants) {
        if (!g.nom?.trim() || !g.prenom?.trim()) {
          this.formError = 'Le nom et le prénom de chaque gérant sont obligatoires.';
          return;
        }
        if (!g.cinOuPasseport?.trim()) {
          this.formError = 'Le CIN ou passeport de chaque gérant est obligatoire.';
          return;
        }
        if (g.estAssocie) {
          const associeExists = this.activeAssocies.some(a => 
            (g.associeId && a.id && g.associeId === a.id) ||
            (g.cinOuPasseport && a.cinOuPasseport && g.cinOuPasseport.trim().toUpperCase() === a.cinOuPasseport.trim().toUpperCase())
          );
          if (!associeExists) {
            this.formError = `Le gérant associé ${g.prenom} ${g.nom} doit correspondre à un associé actif du dossier.`;
            return;
          }
        }
      }

      this.wizardStep = 5;
      return;
    }
  }

  previousWizardStep(): void {
    this.formError = '';
    this.wizardStep = Math.max(1, this.wizardStep - 1);
  }

  saveDossier(): void {
    if (!this.dossierForm.region?.trim() || !this.dossierForm.proposedCompanyName?.trim()) {
      this.formError = 'Veuillez compléter les informations obligatoires.';
      this.wizardStep = 2;
      return;
    }

    const isAe = this.dossierForm.legalFormCode === 'AUTO_ENTREPRENEUR';
    this.isSavingDossier = true;
    this.formError = '';

    const vn = Number(this.dossierForm.valeurNominalePart) || 100;
    const totalParts = computeTotalParts(this.dossierForm.capitalAmountMad, vn);

    const normalizedAssocies = isAe ? undefined : (this.dossierForm.associes || []).map(a => {
      if (a.actif === false) return a;
      const parts = Number(a.nombreParts) || 1;
      return {
        ...a,
        nombreParts: parts,
        montantApport: computeApport(parts, vn),
        pourcentageDetention: totalParts > 0 ? Number(computePourcentageDetention(parts, totalParts)) : 0
      };
    });

    const payload: DossierPayload = {
      ...this.dossierForm,
      proposedCompanyName: this.dossierForm.proposedCompanyName.trim(),
      region: this.dossierForm.region.trim(),
      activityDescription: this.dossierForm.activityDescription ? this.dossierForm.activityDescription.trim() : '',
      headOfficeAddress: this.dossierForm.headOfficeAddress ? this.dossierForm.headOfficeAddress.trim() : '',
      capitalAmountMad: isAe ? 0 : Number(this.dossierForm.capitalAmountMad) || 0,
      valeurNominalePart: isAe ? undefined : vn,
      associes: normalizedAssocies,
      gerants: isAe ? undefined : (this.dossierForm.gerants || [])
    };

    const request = this.wizardMode === 'create'
      ? this.dossierService.createDossier(payload)
      : this.dossierService.updateDossier(this.editingDossierId!, payload);

    request.subscribe({
      next: (dossier) => {
        this.isSavingDossier = false;
        this.isWizardOpen = false;
        this.showToast(this.wizardMode === 'create' ? 'Dossier créé : ajoutez maintenant les pièces demandées.' : 'Informations du dossier mises à jour.');
        this.loadDossiers();
        this.openDossier(dossier.id);
      },
      error: (error) => {
        this.isSavingDossier = false;
        this.formError = this.errorMessage(error, 'Le dossier n’a pas pu être enregistré.');
      }
    });
  }

  chooseLegalForm(code: LegalFormCode): void {
    if (!this.canChangeLegalForm) return;
    this.dossierForm.legalFormCode = code;
    if (code === 'AUTO_ENTREPRENEUR') {
      this.dossierForm.capitalAmountMad = 0;
      this.dossierForm.valeurNominalePart = undefined;
      this.dossierForm.associes = [];
      this.dossierForm.gerants = [];
    } else {
      if (!this.dossierForm.capitalAmountMad || this.dossierForm.capitalAmountMad <= 0) {
        this.dossierForm.capitalAmountMad = code === 'SA' ? 300000 : 100000;
      }
      if (!this.dossierForm.valeurNominalePart || this.dossierForm.valeurNominalePart <= 0) {
        this.dossierForm.valeurNominalePart = 100;
      }
      if (!this.dossierForm.associes) {
        this.dossierForm.associes = [];
      }
      if (!this.dossierForm.gerants) {
        this.dossierForm.gerants = [];
      }
    }
  }

  onFileSelected(item: ChecklistItem, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.selectUploadFile(item, file);
    input.value = '';
  }

  onFileDropped(item: ChecklistItem, event: DragEvent): void {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) this.selectUploadFile(item, file);
  }

  private selectUploadFile(item: ChecklistItem, file: File): void {
    const validExtension = /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!validExtension || file.size > 5 * 1024 * 1024) {
      this.uploadTarget = null;
      this.uploadFile = null;
      this.uploadError = !validExtension ? 'Seuls les fichiers PDF, JPG, JPEG ou PNG sont acceptés.' : 'La taille du fichier ne doit pas dépasser 5 Mo.';
      this.showToast(this.uploadError);
      return;
    }
    this.uploadTarget = item;
    this.uploadFile = file;
    this.uploadNote = '';
    this.uploadError = '';
  }

  cancelUpload(): void {
    if (this.isUploading) return;
    this.uploadTarget = null;
    this.uploadFile = null;
    this.uploadNote = '';
    this.uploadError = '';
  }

  uploadDocument(): void {
    if (!this.selectedDossier || !this.uploadTarget || !this.uploadFile) return;
    this.isUploading = true;
    this.uploadError = '';
    this.documentService.upload(this.selectedDossier.id, this.uploadTarget.documentTypeCode, this.uploadFile, this.uploadNote).subscribe({
      next: (document) => {
        this.isUploading = false;
        this.showToast(document.reviewComment?.trim()
          ? document.reviewComment
          : 'Document ajouté avec succès.');
        this.cancelUpload();
        this.refreshSelectedDossier();
      },
      error: (error) => { this.isUploading = false; this.uploadError = this.errorMessage(error, 'Le document n’a pas pu être déposé.'); }
    });
  }

  requestDocumentDeletion(item: ChecklistItem): void {
    if (!this.selectedDossier || !item.activeDocumentId) return;
    this.documentToDelete = item;
  }

  cancelDocumentDeletion(): void {
    if (!this.isDeletingDocument) this.documentToDelete = null;
  }

  confirmDocumentDeletion(): void {
    if (!this.selectedDossier || !this.documentToDelete?.activeDocumentId) return;
    this.isDeletingDocument = true;
    this.documentService.delete(this.selectedDossier.id, this.documentToDelete.activeDocumentId).subscribe({
      next: () => {
        this.isDeletingDocument = false;
        this.documentToDelete = null;
        this.showToast('Document supprimé.');
        this.refreshSelectedDossier();
      },
      error: (error) => {
        this.isDeletingDocument = false;
        this.showToast(this.errorMessage(error, 'La suppression a échoué.'));
      }
    });
  }

  downloadDocument(documentId: string, filename: string): void {
    if (!this.selectedDossier) return;
    this.documentService.download(this.selectedDossier.id, documentId).subscribe({
      next: (blob) => this.downloadBlob(blob, filename),
      error: (error) => this.showToast(this.errorMessage(error, 'Le téléchargement a échoué.'))
    });
  }

  generateDocument(type: 'STATUTS' | 'FORMULAIRE_UNIQUE'): void {
    if (!this.selectedDossier) return;
    this.documentService.generate(this.selectedDossier.id, type).subscribe({
      next: (document) => {
        this.showToast('Modèle pré-rempli téléchargé : vérifiez-le, signez-le puis déposez la version finale.');
        this.refreshSelectedDossier();
        this.downloadDocument(document.id, document.fileName);
      },
      error: (error) => this.showToast(this.errorMessage(error, 'La génération du document a échoué.'))
    });
  }

  submitDossier(): void {
    if (!this.selectedDossier || !this.editableDossier || this.isSubmitting) return;
    if (!this.requiredDocumentsComplete) {
      this.showToast(`${this.pendingDocumentsCount} pièce(s) obligatoire(s) restent à déposer avant la soumission.`);
      return;
    }
    if (this.paymentRequiredBeforeSubmission) {
      this.showToast('Le règlement des frais de cette première étape est requis avant la soumission.');
      this.startPayment(this.paymentRequiredBeforeSubmission);
      return;
    }
    this.isSubmitting = true;
    this.dossierService.submitDossier(this.selectedDossier.id).subscribe({
      next: (result) => {
        this.isSubmitting = false;
        this.showToast(result.message || 'Dossier soumis avec succès.');
        this.refreshSelectedDossier();
        this.loadNotifications();
      },
      error: (error) => { this.isSubmitting = false; this.showToast(this.errorMessage(error, 'La soumission a échoué.')); }
    });
  }

  startPayment(step: StepTracking): void {
    if (!this.selectedDossier || this.isStartingPayment) return;
    const pending = this.payments.find(payment => payment.stepTrackingId === step.id && payment.status === 'EN_ATTENTE');
    if (pending) { this.openPaymentModal(pending, step); return; }
    this.isStartingPayment = true;
    this.paymentService.initiate(this.selectedDossier.id, step.id, step.feeMad).subscribe({
      next: (payment) => {
        this.isStartingPayment = false;
        this.payments = [payment, ...this.payments.filter(item => item.id !== payment.id)];
        this.openPaymentModal(payment, step);
      },
      error: (error) => { this.isStartingPayment = false; this.showToast(this.errorMessage(error, 'Impossible d’initialiser le paiement.')); }
    });
  }

  private openPaymentModal(payment: Payment, step: StepTracking): void {
    this.paymentToConfirm = payment;
    this.paymentStep = step;
    this.paymentForm = this.emptyPaymentForm();
    this.paymentError = '';
    this.isPaymentModalOpen = true;
  }

  closePaymentModal(): void {
    if (this.isConfirmingPayment) return;
    this.isPaymentModalOpen = false;
    this.paymentToConfirm = null;
    this.paymentStep = null;
    this.paymentError = '';
  }

  confirmPayment(): void {
    if (!this.selectedDossier || !this.paymentToConfirm) return;
    const payment = this.paymentForm;
    if (!payment.cardNumber.replace(/\s/g, '') || !payment.cardHolder.trim() || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(payment.expirationDate) || !/^\d{3,4}$/.test(payment.cvv)) {
      this.paymentError = 'Veuillez renseigner une carte de démonstration valide (MM/AA et CVV à 3 ou 4 chiffres).';
      return;
    }
    this.isConfirmingPayment = true;
    this.paymentError = '';
    this.paymentService.confirm(this.selectedDossier.id, this.paymentToConfirm.id, {
      ...payment,
      cardNumber: payment.cardNumber.replace(/\s/g, ''),
      cardHolder: payment.cardHolder.trim()
    }).subscribe({
      next: (confirmed) => {
        this.isConfirmingPayment = false;
        this.payments = this.payments.map(item => item.id === confirmed.id ? confirmed : item);
        this.closePaymentModal();
        this.showToast('Paiement simulé confirmé. Votre dossier a été actualisé.');
        this.refreshSelectedDossier();
        this.loadNotifications();
      },
      error: (error) => { this.isConfirmingPayment = false; this.paymentError = this.errorMessage(error, 'La confirmation du paiement a échoué.'); }
    });
  }

  hasConfirmedPayment(stepId: string): boolean { return this.payments.some(payment => payment.stepTrackingId === stepId && payment.status === 'CONFIRME'); }

  downloadReceipt(payment: Payment): void {
    if (!this.selectedDossier) return;
    this.paymentService.downloadReceipt(this.selectedDossier.id, payment.id).subscribe({
      next: (blob) => this.downloadBlob(blob, `Recu_${payment.simulatedReference}.pdf`),
      error: (error) => this.showToast(this.errorMessage(error, 'Le reçu n’a pas pu être téléchargé.'))
    });
  }

  toggleNotifications(): void { this.isNotificationsOpen = !this.isNotificationsOpen; if (this.isNotificationsOpen) this.loadNotifications(); }

  loadNotifications(): void {
    this.isLoadingNotifications = true;
    this.notificationService.getNotifications(undefined, 0, 15).subscribe({
      next: (response) => {
        this.notificationsSource = response.items ?? [];
        this.notifications = this.mapNotifications(this.notificationsSource);
        this.unreadCount = response.unreadCount ?? 0;
        this.isLoadingNotifications = false;
      },
      error: () => { this.isLoadingNotifications = false; }
    });
  }

  openNotification(notification: NotificationItem): void {
    const openRelatedDossier = () => { this.isNotificationsOpen = false; if (notification.dossierId) this.openDossier(notification.dossierId); };
    if (notification.read) { openRelatedDossier(); return; }
    this.notificationService.markAsRead(notification.id).subscribe({
      next: () => { notification.read = true; this.unreadCount = Math.max(0, this.unreadCount - 1); openRelatedDossier(); },
      error: () => openRelatedDossier()
    });
  }

  markAllNotificationsRead(): void {
    this.notificationService.markAllAsRead().subscribe({
      next: () => { this.notifications = this.notifications.map(notification => ({ ...notification, read: true })); this.unreadCount = 0; },
      error: () => this.showToast('Impossible de mettre à jour les notifications.')
    });
  }

  logout(): void {
    this.isLoggingOut = true;
    this.authService.logout().subscribe({ next: () => this.isLoggingOut = false, error: () => this.isLoggingOut = false });
  }

  private applyLocalization(): void {
    if (this.selectedDossierSource) {
      this.selectedDossier = this.localizeDossier(this.selectedDossierSource);
    }
    if (this.checklistSource.length) {
      this.checklist = this.mapChecklist(this.checklistSource);
    }
    if (this.auditEventsSource.length) {
      this.auditEvents = this.mapAuditEvents(this.auditEventsSource);
    }
    if (this.notificationsSource.length) {
      this.notifications = this.mapNotifications(this.notificationsSource);
    }
  }

  private localizeDossier(dossier: DossierDetail): DossierDetail {
    return {
      ...dossier,
      rejectionReason: dossier.rejectionReason ? this.i18n.fr(dossier.rejectionReason) : dossier.rejectionReason,
      steps: (dossier.steps ?? []).map((step) => ({
        ...step,
        label: this.i18n.fr(step.label),
        organizationName: this.i18n.fr(step.organizationName ?? 'Guichet Foundly'),
        rejectionReason: step.rejectionReason ? this.i18n.fr(step.rejectionReason) : step.rejectionReason
      }))
    };
  }

  private mapChecklist(items: ChecklistItem[]): ChecklistItem[] {
    return items.map((item) => ({ ...item, label: this.i18n.fr(item.label) }));
  }

  private mapAuditEvents(events: AuditEvent[]): AuditEvent[] {
    return events.map((event) => ({
      ...event,
      action: this.i18n.fr(event.action),
      details: event.details ? this.i18n.fr(event.details) : event.details,
      reason: event.reason ? this.i18n.fr(event.reason) : event.reason
    }));
  }

  private mapNotifications(items: NotificationItem[]): NotificationItem[] {
    return items.map((n) => ({
      ...n,
      title: this.i18n.fr(n.title),
      body: this.i18n.fr(n.body)
    }));
  }

  regionLabel(region: string): string {
    return this.i18n.fr(region);
  }

  submitDetailButtonLabel(): string {
    if (this.isSubmitting) return this.i18n.fr('Envoi…');
    if (this.selectedDossier?.status === 'A_CORRIGER') return this.i18n.fr('Envoyer mes corrections');
    return this.i18n.fr('Soumettre le dossier');
  }

  checklistStatusLine(): string {
    if (this.isLoadingChecklist) return this.i18n.fr('Actualisation…');
    if (this.pendingDocumentsCount) {
      return `${this.pendingDocumentsCount} ${this.i18n.fr('pièce(s) obligatoire(s) manquante(s)')}`;
    }
    return this.i18n.fr('Toutes les pièces requises sont déposées.');
  }

  stepDurationLine(step: StepTracking): string | null {
    if (!step.indicativeDurationDays) return null;
    return `${this.i18n.fr('délai indicatif :')} ${step.indicativeDurationDays} ${this.i18n.fr('j')}`;
  }

  paymentStepActionLabel(): string {
    return this.isStartingPayment ? this.i18n.fr('Initialisation…') : this.i18n.fr('Payer les frais');
  }

  unreadNotificationsLabel(): string {
    const n = this.unreadCount;
    return n <= 1
      ? this.i18n.t('dash.notifications.unread', { count: n })
      : this.i18n.t('dash.notifications.unreadPlural', { count: n });
  }

  companyNameFieldLabel(): string {
    return this.isAutoEntrepreneur
      ? this.i18n.fr('Nom commercial envisagé')
      : this.i18n.fr('Nom envisagé de l’entreprise');
  }

  statusLabel(status: DossierStatus): string {
    const key: Record<DossierStatus, string> = {
      BROUILLON: 'dash.status.brouillon',
      SOUMIS: 'dash.status.soumis',
      EN_COURS: 'dash.status.en_cours',
      A_CORRIGER: 'dash.status.a_corriger',
      FINALISE: 'dash.status.finalise'
    };
    return this.i18n.t(key[status] ?? status);
  }

  stepStatusLabel(status: string): string {
    const fr = { EN_ATTENTE: 'À venir', EN_COURS: 'En cours', VALIDEE: 'Validée', REJETEE: 'À corriger' }[status] ?? status;
    return this.i18n.fr(fr);
  }

  legalFormLabel(code: LegalFormCode): string {
    const def = this.legalFormDefs.find((f) => f.code === code);
    return def ? this.i18n.t(def.titleKey) : this.i18n.fr(code.replace('_', ' '));
  }

  stepLabel(label: string | null | undefined): string {
    return label ? this.i18n.fr(label) : this.i18n.t('dash.step.prep');
  }

  formatMoney(value: number | null | undefined): string {
    const locale = this.i18n.lang() === 'ar' ? 'ar-MA' : 'fr-MA';
    return new Intl.NumberFormat(locale, { style: 'currency', currency: 'MAD', maximumFractionDigits: 2 }).format(value ?? 0);
  }

  formatDate(value: string | null | undefined): string {
    if (!value) return '—';
    return this.i18n.formatDateLocale(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });
  }

  paginationLabel(): string {
    return this.i18n.t('dash.pagination.page', {
      current: this.dossierPage + 1,
      total: this.dossierTotalPages
    });
  }

  governanceFoundersSummary(founders: number, managers: number): string {
    return this.i18n.t('dash.governance.foundersSummary', { founders, managers });
  }

  checklistRequirementLabel(required: boolean): string {
    const tag = required ? this.i18n.t('dash.checklist.requiredTag') : this.i18n.t('dash.checklist.optional');
    return `${tag} · ${this.i18n.t('dash.checklist.fileHint')}`;
  }

  private emptyDossierForm(): DossierPayload {
    return {
      legalFormCode: 'SARL_AU',
      proposedCompanyName: '',
      region: '',
      activityDescription: '',
      capitalAmountMad: 100000,
      headOfficeAddress: '',
      valeurNominalePart: 100,
      associes: [],
      gerants: []
    };
  }

  private isDocumentSubmitted(documentTypeCode: string): boolean {
    return this.checklist.some(item => item.documentTypeCode === documentTypeCode && item.submitted);
  }
  private emptyPaymentForm(): PaymentConfirmation { return { cardNumber: '', cardHolder: '', expirationDate: '', cvv: '' }; }
  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }
  private errorMessage(error: unknown, fallback: string): string {
    const candidate = error as { error?: { message?: unknown }; message?: unknown };
    const message = candidate?.error?.message ?? candidate?.message;
    return typeof message === 'string' && message.trim() ? message : fallback;
  }
  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastTimer = setTimeout(() => this.toastMessage = '', 4200);
  }
}
