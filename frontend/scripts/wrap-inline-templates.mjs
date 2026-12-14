import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const files = [
  'components/dashboard/associes-manager.component.ts',
  'components/dashboard/gerants-manager.component.ts'
];

function shouldSkipText(text) {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || t.length < 2 || t.length > 160) return true;
  if (t.includes('{{') || t.includes('translate')) return true;
  if (/[;{}$\\]/.test(t) && !/[àéèêëïîôùûç]/.test(t)) return true;
  if (!/[A-Za-zàâäéèêëïîôùûüçÀÂÄÉÈÊËÏÎÔÙÛÜÇ]/.test(t)) return true;
  return false;
}

function wrapLine(line) {
  if (/@|translate\|/.test(line)) return line;
  return line.replace(/>([^<{}]+)</g, (match, raw) => {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (shouldSkipText(text)) return match;
    const escaped = text.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    return `>{{ '${escaped}' | translate }}<`;
  });
}

for (const rel of files) {
  const p = path.join(__dirname, '../src/app', rel);
  let content = fs.readFileSync(p, 'utf8');
  const m = content.match(/(template:\s*`)([\s\S]*?)(`,\s*\n\s*styles)/);
  if (!m) continue;
  const wrapped = m[2].split('\n').map(wrapLine).join('\n');
  content = content.replace(m[0], `${m[1]}${wrapped}${m[3]}`);
  fs.writeFileSync(p, content, 'utf8');
  console.log('Wrapped', rel);
}