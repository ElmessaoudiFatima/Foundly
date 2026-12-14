import fs from 'fs';
import path from 'path';

function walk(d, acc = []) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) walk(p, acc);
    else if (/\.(html|ts)$/.test(f)) acc.push(p);
  }
  return acc;
}

function extract(file) {
  const t = fs.readFileSync(file, 'utf8');
  const out = [];
  const re = /\{\{\s*(?:\(\s*)?['"]([^'"\n]{2,240})['"]\s*(?:\)\s*)?\|\s*translate/g;
  let m;
  while ((m = re.exec(t))) out.push(m[1]);
  const re2 = /translate\}\}\s*([^<{]{3,80})/g;
  return out;
}

const arText = [
  'src/app/i18n/entrepreneur-ui.i18n.ts',
  'src/app/i18n/agent-ui.i18n.ts',
  'src/app/i18n/admin-ui.i18n.ts',
  'src/app/i18n/dashboard.i18n.ts',
  'src/app/i18n/admin-nav.i18n.ts',
  'src/app/i18n/gap-ar.i18n.ts',
  'src/app/i18n/messages.ar.ts',
].map((f) => fs.readFileSync(f, 'utf8')).join('\n');

const arabicValues = new Map();
const kv = /(['"])((?:\\.|(?!\1).)*)\1\s*:\s*(['"])((?:\\.|(?!\3).)*)\3/g;
let m;
while ((m = kv.exec(arText))) {
  arabicValues.set(m[2].replace(/\\'/g, "'"), m[4]);
}

const roots = ['src/app/components/agent', 'src/app/components/admin', 'src/app/components/dashboard'];
const missing = [];
for (const root of roots) {
  for (const f of walk(root)) {
    for (const s of extract(f)) {
      if (!/[A-Za-zÀ-ÿ]/.test(s)) continue;
      if (/^(dash|admin|agent|auth|common|home|lang|dashboard)\./.test(s)) continue;
      const val = arabicValues.get(s);
      const arabic = val && /[\u0600-\u06FF]/.test(val);
      if (!arabic) missing.push(`${path.relative('src/app/components', f)} :: ${s}`);
    }
  }
}
console.log('untranslated', missing.length);
console.log([...new Set(missing)].join('\n'));
