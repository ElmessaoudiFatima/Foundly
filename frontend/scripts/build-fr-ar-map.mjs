import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(__dirname, '../src/app');

const CODE_NOISE = /^\s*(\/\/|import |export |class |function |const |let |return |if \(|this\.)/;

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.(html|ts)$/.test(name) && !name.endsWith('.spec.ts')) out.push(p);
  }
  return out;
}

function extractFromHtml(content) {
  const found = new Set();
  const re = />([^<{}@]+)</g;
  let m;
  while ((m = re.exec(content))) {
    const s = m[1].replace(/\s+/g, ' ').trim();
    if (s.length < 2 || s.length > 220) continue;
    if (s.includes('{{') || s.includes('translate')) continue;
    if (/[;=]/.test(s)) continue;
    if (!/[A-Za-zàâäéèêëïîôùûüç]/.test(s)) continue;
    found.add(s);
  }
  return found;
}

function extractFromTs(content) {
  const found = new Set();
  const patterns = [
    /['`]([^'`]{3,180}[A-Za-zàâäéèêëïîôùûüç][^'`]*)['`]/g,
    /\| translate \}\}/g
  ];
  for (const re of patterns.slice(0, 1)) {
    let m;
    while ((m = re.exec(content))) {
      const s = m[1].replace(/\s+/g, ' ').trim();
      if (s.length < 2 || s.length > 220) continue;
      if (/^[A-Z_]+$/.test(s) && !s.includes(' ')) continue;
      if (/^https?:/.test(s) || /^\/[a-z]/.test(s)) continue;
      if (!/[A-Za-zàâäéèêëïîôùûüç]/.test(s)) continue;
      if (/[{}]|\.subscribe|\.pipe|HttpError/.test(s)) continue;
      if (/\.component|\.service|\.html|\.ts|node_modules|aria-label\]=/.test(s)) continue;
      if (/^[\.\/<\[]/.test(s)) continue;
      found.add(s);
    }
  }
  return found;
}

function extractInlineTemplate(content) {
  const m = content.match(/template:\s*`([\s\S]*?)`,\s*\n\s*styles/);
  if (!m) return new Set();
  return extractFromHtml(m[1]);
}

const manualPath = path.join(__dirname, 'manual-ar-core.json');
const manual = JSON.parse(fs.readFileSync(manualPath, 'utf8'));
const all = new Set();
for (const f of walk(appRoot)) {
  const content = fs.readFileSync(f, 'utf8');
  if (f.endsWith('.html')) extractFromHtml(content).forEach((s) => all.add(s));
  else {
    extractFromTs(content).forEach((s) => all.add(s));
    extractInlineTemplate(content).forEach((s) => all.add(s));
  }
}

const merged = { ...manual };
for (const fr of [...all].sort()) {
  if (!merged[fr]) merged[fr] = manual[fr] ?? fr;
}

const lines = Object.entries(merged)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([fr, ar]) => `  ${JSON.stringify(fr)}: ${JSON.stringify(ar)},`)
  .join('\n');

const outPath = path.join(appRoot, 'i18n/fr-ar-literal.ts');
fs.writeFileSync(
  outPath,
  `/** FR → AR (UI + messages dynamiques) */\nexport const FR_AR_LITERAL: Record<string, string> = {\n${lines}\n};\n`,
  'utf8'
);

const missing = Object.entries(merged).filter(([, ar]) => ar === '' || ar === undefined).length;
const untranslated = Object.entries(merged).filter(([fr, ar]) => ar === fr).length;
console.log(`Entrées: ${Object.keys(merged).length}, non traduites (ar===fr): ${untranslated}, extraites: ${all.size}`);