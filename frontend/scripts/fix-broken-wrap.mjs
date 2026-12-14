/**
 * Retire les | translate appliqués par erreur sur du code de contrôle Angular (@if, @else, etc.)
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.join(__dirname, '../src/app');

const RE = /\{\{\s*'((?:\\'|[^'])*)'\s*\|\s*translate\s*\}\}/g;

function mustUnwrap(decoded) {
  if (/[@{}]/.test(decoded)) return true;
  if (/\b@if\b|\b@else\b|\b@for\b/.test(decoded)) return true;
  if (decoded.includes('>') || decoded.includes('"') || decoded.includes('/>')) return true;
  if (/^\s*\}/.test(decoded) || /\{\s*$/.test(decoded)) return true;
  return false;
}

function decode(s) {
  return s.replace(/\\'/g, "'");
}

function fixContent(content) {
  return content.replace(RE, (full, inner) => {
    const decoded = decode(inner);
    return mustUnwrap(decoded) ? decoded : full;
  });
}

function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p);
    else if (name.endsWith('.html') || name.endsWith('.ts')) {
      const raw = fs.readFileSync(p, 'utf8');
      const fixed = fixContent(raw);
      if (fixed !== raw) fs.writeFileSync(p, fixed, 'utf8');
    }
  }
}

walk(appRoot);
console.log('fix-broken-wrap done');