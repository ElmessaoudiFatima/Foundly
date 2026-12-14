import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/app/components/agent/agent.component.html');
const map = {
  "'Espace Agent Administratif' | translate": "'agent.space' | translate",
  "'File de traitement des dossiers' | translate": "'agent.title' | translate",
  "'AGENT' | translate": "'agent.badge' | translate",
  "'Tableau de bord' | translate": "'agent.nav.dashboard' | translate",
  "'File d\\'attente' | translate": "'agent.nav.queue' | translate",
  "'Historique' | translate": "'agent.nav.history' | translate",
  "'Mon profil' | translate": "'agent.nav.profile' | translate",
  "'Déconnexion' | translate": "'common.logout' | translate",
};

let html = fs.readFileSync(file, 'utf8');
for (const [from, to] of Object.entries(map)) {
  html = html.split(from).join(to);
}
fs.writeFileSync(file, html, 'utf8');
console.log('agent nav keys applied');