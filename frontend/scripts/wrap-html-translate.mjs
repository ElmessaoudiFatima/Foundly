/**
 * Enveloppe CHAQUE segment de texte HTML (entre balises) avec | translate
 * sans ignorer les lignes qui contiennent (click) ou @if.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(__dirname, '../src/app');

const BRAND_KEEP = /^(Foundly|OMPIC|CRI|DGI|CNSS|SARL|SA|AUTO_ENTREPRENEUR)$/i;

function shouldSkipSegment(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || t.length < 2 || t.length > 200) return true;
  if (t.includes('{{') || t.includes('translate') || t.includes('@if') || t.includes('@for')) return true;
  if (/[@{}]/.test(t)) return true;
  if (/[;=]/.test(t)) return true;
  if (!/[A-Za-zàâäéèêëïîôùûüçÀÂÄÉÈÊËÏÎÔÙÛÜÇ]/.test(t)) return true;
  if (BRAND_KEEP.test(t)) return true;
  if (/^[\d\s%$+.,:;!?\-–—…°/]+$/.test(t)) return true;
  return false;
}

function wrapContent(content) {
  return content.replace(/>([^<]+)</g, (match, raw) => {
    if (raw.includes('{{') || raw.includes('| translate')) return match;
    const text = raw.replace(/\s+/g, ' ').trim();
    if (shouldSkipSegment(text)) return match;
    const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `>{{ '${escaped}' | translate }}<`;
  });
}

function wrapFile(filePath) {
  let html = fs.readFileSync(filePath, 'utf8');
  html = wrapContent(html);
  fs.writeFileSync(filePath, html, 'utf8');
}

function wrapInlineTs(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  const m = content.match(/(template:\s*`)([\s\S]*?)(`,\s*\n\s*styles)/);
  if (!m) return;
  const wrapped = wrapContent(m[2]);
  content = content.replace(m[0], `${m[1]}${wrapped}${m[3]}`);
  fs.writeFileSync(filePath, content, 'utf8');
}

function walkHtml(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walkHtml(p);
    else if (name.endsWith('.html')) wrapFile(p);
  }
}

walkHtml(appRoot);
wrapInlineTs(path.join(appRoot, 'components/dashboard/associes-manager.component.ts'));
wrapInlineTs(path.join(appRoot, 'components/dashboard/gerants-manager.component.ts'));
console.log('Full segment HTML wrap done');