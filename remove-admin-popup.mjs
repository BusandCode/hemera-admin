// Hemera admin: remove the "things waiting" pop-up (the one you must click Okay on).
// Keeps the Product Requests page and the loading bar.
// Run from the ROOT of hemera-admin:  node remove-admin-popup.mjs
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = existsSync(join('src', 'app')) ? 'src' : existsSync('app') ? '.' : null;
if (!root || !existsSync('package.json')) {
  console.error('Run this from the root of hemera-admin (the folder with package.json).');
  process.exit(1);
}
const at = (p) => (root === '.' ? p : join(root, p));

const shell = at('components/admin/shell.tsx');
let text = readFileSync(shell, 'utf8');
const crlf = text.includes('\r\n');
text = text.replace(/\r\n/g, '\n');
const before = text;
text = text.replace("import { ActionAlert } from '@/components/admin/action-alert';\n", '');
text = text.replace('        <ActionAlert />\n', '');
if (text.includes('ActionAlert')) {
  console.log('  CHECK    ' + shell + ' still mentions ActionAlert — send me the file.');
  process.exit(1);
}
if (text !== before) {
  writeFileSync(shell, crlf ? text.replace(/\n/g, '\r\n') : text);
  console.log('  updated  ' + shell);
} else {
  console.log('  already  ' + shell);
}

for (const f of ['components/admin/action-alert.tsx', 'app/api/admin/pending-actions']) {
  const p = at(f);
  if (existsSync(p)) { rmSync(p, { recursive: true, force: true }); console.log('  deleted  ' + p); }
  else console.log('  gone     ' + p);
}
console.log('\nDone. The pop-up is removed.');
