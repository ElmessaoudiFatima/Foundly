/**
 * Remplit manual-ar-core.json pour les clés FR extraites encore sans traduction (ar===fr).
 * Utilise l'API publique MyMemory (fr|ar), avec cache et pause entre requêtes.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manualPath = path.join(__dirname, 'manual-ar-core.json');
const literalPath = path.join(__dirname, '../src/app/i18n/fr-ar-literal.ts');

const manual = JSON.parse(fs.readFileSync(manualPath, 'utf8'));
const literalSrc = fs.readFileSync(literalPath, 'utf8');
const re = /^\s*(.+?):\s*(.+?),?\s*$/gm;
const literal = {};
let m;
while ((m = re.exec(literalSrc))) {
  try {
    literal[JSON.parse(m[1])] = JSON.parse(m[2]);
  } catch {
    /* skip */
  }
}

const BRAND = /^(Foundly|OMPIC|CRI|DGI|CNSS|SARL|SA|MAD|DH)$/i;
const skip = (fr) =>
  !fr ||
  fr.length > 450 ||
  fr.length < 3 ||
  BRAND.test(fr.trim()) ||
  /^[\d\s%$+.,:;!?\-–—…°/()]+$/.test(fr) ||
  /^https?:/.test(fr) ||
  /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(fr) ||
  /\.(component|service|html|ts|css|mjs)/.test(fr) ||
  /^[\.\/<\[]/.test(fr);

const todo = [];
for (const [fr, ar] of Object.entries(literal)) {
  if (ar !== fr) continue;
  if (manual[fr] && manual[fr] !== fr) continue;
  if (skip(fr)) continue;
  todo.push(fr);
}

console.log(`À traduire: ${todo.length}`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function translateOne(text) {
  const q = encodeURIComponent(text.slice(0, 480));
  const url = `https://api.mymemory.translated.net/get?q=${q}&langpair=fr|ar`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const out = data?.responseData?.translatedText;
  if (!out || out.toUpperCase() === text.toUpperCase()) return null;
  return out;
}

let done = 0;
let failed = 0;
for (const fr of todo) {
  try {
    const ar = await translateOne(fr);
    if (ar) {
      manual[fr] = ar;
      done++;
      if (done % 25 === 0) {
        fs.writeFileSync(manualPath, JSON.stringify(manual, null, 2), 'utf8');
        console.log(`… ${done}/${todo.length}`);
      }
    } else {
      failed++;
    }
  } catch (e) {
    failed++;
    console.warn('Erreur:', fr.slice(0, 40), e.message);
    await sleep(3000);
  }
  await sleep(1200);
}

fs.writeFileSync(manualPath, JSON.stringify(manual, null, 2), 'utf8');
console.log(`Terminé: ${done} traduits, ${failed} échecs, manual total ${Object.keys(manual).length}`);