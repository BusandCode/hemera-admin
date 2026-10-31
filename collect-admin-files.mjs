// Hemera admin: collects the files I need into admin-files.txt (reads only, changes nothing).
// Run from the ROOT of hemera-admin:  node collect-admin-files.mjs
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = existsSync(join('src', 'app')) ? 'src' : '.';
const want = ['lib/queries/accounts.ts', 'lib/queries/users.ts', 'lib/subscriptions/status.ts',
  'app/admin/subscribers/page.tsx', 'app/admin/subscribers/[id]/page.tsx', 'app/admin/partner-requests/[id]/page.tsx',
  'lib/queries/subscriptions.ts'];
const found = new Set();
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); if (n === 'node_modules' || n.startsWith('.')) continue;
  if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(n)) {
    const t = readFileSync(p, 'utf8');
    if (/purge|reactivate|banned_until|ban_duration|restricted|useAccountLifecycle|deletion_reason/.test(t)) found.add(p); } } };
walk(root);
for (const w of want) { const p = join(root, w); if (existsSync(p)) found.add(p); }
let out = '';
for (const p of [...found].sort()) {
  const t = readFileSync(p, 'utf8').replace(/eyJ[A-Za-z0-9_\-.]{20,}|sb_secret_[A-Za-z0-9_\-]+|[A-Fa-f0-9]{40,}/g, '***');
  out += `\n===== ${p}\n${t}\n`;
}
writeFileSync('admin-files.txt', out);
console.log(`Saved ${found.size} files to admin-files.txt — attach that file in the chat.`);
