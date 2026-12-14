import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dashHtml = path.join(__dirname, '../src/app/components/dashboard/dashboard.component.html');
const adminHtml = path.join(__dirname, '../src/app/components/admin/admin.component.html');

const dashMap = {
  "'Notifications' | translate": "'dash.notifications.title' | translate",
  "'Tout lire' | translate": "'dash.notifications.markAll' | translate",
  "'Chargement…' | translate": "'common.loading' | translate",
  "'Vous êtes à jour.' | translate": "'dash.notifications.empty' | translate",
  "'Entrepreneur' | translate": "'dashboard.role.entrepreneur' | translate",
  "'Votre guichet unique est actif' | translate": "'dashboard.welcome.badge' | translate",
  "'Créez votre dossier, rassemblez vos pièces et suivez chaque formalité de votre entreprise depuis un seul espace.' | translate": "'dashboard.welcome.text' | translate",
  "'+ Créer un dossier' | translate": "'dash.createDossierBtn' | translate",
  "'Dossiers créés' | translate": "'dash.summary.created' | translate",
  "'À compléter' | translate": "'dash.summary.todo' | translate",
  "'Finalisés' | translate": "'dash.summary.done' | translate",
  "'Mes démarches' | translate": "'dash.list.kicker' | translate",
  "'Mes dossiers de création' | translate": "'dash.list.title' | translate",
  "'Statut' | translate": "'dash.filter.status' | translate",
  "'Tous les statuts' | translate": "'dash.filter.all' | translate",
  "'Brouillon' | translate": "'dash.status.brouillon' | translate",
  "'À corriger' | translate": "'dash.status.a_corriger' | translate",
  "'Soumis' | translate": "'dash.status.soumis' | translate",
  "'En cours' | translate": "'dash.status.en_cours' | translate",
  "'Finalisé' | translate": "'dash.status.finalise' | translate",
  "'Chargement de vos dossiers…' | translate": "'dash.list.loading' | translate",
  "'Aucun dossier pour le moment' | translate": "'dash.list.emptyTitle' | translate",
  "'Lancez votre première démarche : Foundly vous guidera à chaque étape.' | translate": "'dash.list.emptyText' | translate",
  "'Démarrer mon dossier' | translate": "'dash.list.start' | translate",
  "'Précédent' | translate": "'dash.pagination.prev' | translate",
  "'Retour à mes dossiers' | translate": "'dash.detail.back' | translate",
  "'Ouverture de votre dossier…' | translate": "'dash.detail.loading' | translate",
  "'Entreprise en préparation' | translate": "'dash.detail.companyPending' | translate",
  "'Créé le' | translate": "'dash.detail.createdOn' | translate",
  "'Modifier' | translate": "'dash.detail.edit' | translate",
  "'Des corrections sont demandées' | translate": "'dash.correction.title' | translate",
  "'Consultez les documents signalés puis renvoyez votre dossier.' | translate": "'dash.correction.hint' | translate",
  "'Suivi en temps réel' | translate": "'dash.progress.kicker' | translate",
  "'du parcours réalisé' | translate": "'dash.progress.percent' | translate",
  "'étapes' | translate": "'dash.progress.steps' | translate",
  "'Pièces justificatives' | translate": "'dash.checklist.kicker' | translate",
  "'Checklist documentaire' | translate": "'dash.checklist.title' | translate",
  "'Générer' | translate": "'dash.doc.generate' | translate",
  "'Déposer' | translate": "'dash.doc.upload' | translate",
  "'Informations' | translate": "'dash.info.kicker' | translate",
  "'Votre entreprise' | translate": "'dash.info.company' | translate",
  "'Forme juridique' | translate": "'dash.info.legalForm' | translate",
  "'Capital social' | translate": "'dash.info.capital' | translate",
  "'Siège social' | translate": "'dash.info.headOffice' | translate",
  "'Activité' | translate": "'dash.info.activity' | translate",
  "'À renseigner' | translate": "'dash.info.todo' | translate",
  "'Le blocage du capital est requis pour ce dossier.' | translate": "'dash.capital.required' | translate",
  "'Règlements' | translate": "'dash.payments.kicker' | translate",
  "'Paiements simulés' | translate": "'dash.payments.title' | translate",
  "'Gouvernance & Capital' | translate": "'dash.governance.kicker' | translate",
  "'Associés et Gérance' | translate": "'dash.governance.title' | translate",
  "'Modifier les associés & gérants' | translate": "'dash.governance.edit' | translate",
  "'Valeur nominale' | translate": "'dash.governance.nominal' | translate",
  "'Total parts' | translate": "'dash.governance.totalParts' | translate",
  "'Répartition' | translate": "'dash.governance.split' | translate",
  "'Déconnexion' | translate": "'dashboard.logout' | translate",
};

const adminMap = {
  "'ADMIN' | translate": "'admin.badge' | translate",
  "'Tableau de bord' | translate": "'admin.tab.dashboard' | translate",
  "'Tous les dossiers' | translate": "'admin.tab.dossiers' | translate",
  "'Comptes agents' | translate": "'admin.tab.agentsAccounts' | translate",
  "'Organismes' | translate": "'admin.tab.organismsShort' | translate",
  "'Workflows' | translate": "'admin.tab.workflows' | translate",
  "'Mon profil' | translate": "'admin.tab.profile' | translate",
  "'Déconnexion' | translate": "'common.logout' | translate",
  "'Administration centrale' | translate": "'admin.nav.central' | translate",
  "'Administrateur Foundly' | translate": "'admin.role.title' | translate",
  "'Pilotage de la plateforme' | translate": "'admin.dashboard.title' | translate",
  "'Suivez les volumes, la performance et les points de vigilance.' | translate": "'admin.dashboard.subtitle' | translate",
  "'6 derniers mois' | translate": "'admin.filter.last6' | translate",
  "'3 derniers mois' | translate": "'admin.filter.last3' | translate",
  "'Toutes les régions' | translate": "'admin.filter.allRegions' | translate",
  "'Chargement des indicateurs depuis la base de données...' | translate": "'admin.loading' | translate",
  "'Total dossiers' | translate": "'admin.kpi.total' | translate",
  "'Dossiers en cours' | translate": "'admin.kpi.inProgress' | translate",
  "'Dossiers finalisés' | translate": "'admin.kpi.done' | translate",
  "'Taux de rejet' | translate": "'admin.kpi.rejection' | translate",
  "'Durée moyenne' | translate": "'admin.kpi.avgDuration' | translate",
  "'Volume mensuel de dossiers' | translate": "'admin.chart.monthly' | translate",
};

function apply(file, map) {
  let html = fs.readFileSync(file, 'utf8');
  for (const [from, to] of Object.entries(map)) {
    html = html.split(from).join(to);
  }
  fs.writeFileSync(file, html, 'utf8');
}

apply(dashHtml, dashMap);
apply(adminHtml, adminMap);
console.log('dash + admin nav keys applied');