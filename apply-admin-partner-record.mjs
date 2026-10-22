import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin, Full record: a partner's automatic basic profile is shown with the login account,
// not as "Customer app". Customer sections appear for a partner only if they hold real customer data.
// Run from the ROOT of hemera-admin:  node apply-admin-partner-record.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "lib/admin/full-record.ts",
  "marker": "isPartner",
  "edits": [
   [
    "  sections.push(...((await Promise.all(customer.map((s) => readSection(db, s)))).filter(Boolean) as RecordSection[]));\n\n  // Partner (Hemera Business)\n  const { data: vendor } = await db.from('vendors').select('*').eq('user_id', userId).maybeSingle();\n  if (vendor) {",
    "  // Partner (Hemera Business)?\n  const { data: vendor } = await db.from('vendors').select('*').eq('user_id', userId).maybeSingle();\n  const role = String(u?.user_metadata?.role ?? '').toLowerCase();\n  const isPartner = !!vendor || role === 'vendor' || role === 'partner';\n\n  const customerSections = (await Promise.all(customer.map((s) => readSection(db, s)))).filter(Boolean) as RecordSection[];\n  if (!isPartner) {\n    sections.push(...customerSections);\n  } else {\n    // Every login gets a basic profile (and sometimes an empty wallet) automatically. For a partner\n    // that is not customer activity: show the profile with the account, and customer sections\n    // only when there is real customer data in them.\n    for (const s of customerSections) {\n      if (s.key === 'profile') {\n        sections.push({\n          ...s,\n          title: 'Basic profile (created with the login)',\n          group: 'account',\n          rows: s.rows.map((r) => {\n            const { referral_code: _r, ...rest } = r as Record<string, unknown>;\n            return rest;\n          }),\n        });\n        continue;\n      }\n      if (s.key === 'notif_settings') continue;\n      const rows = s.key === 'wallet' ? s.rows.filter((r) => Number((r as any).balance_kobo ?? 0) !== 0) : s.rows;\n      if (rows.length) sections.push({ ...s, rows });\n    }\n  }\n\n  if (vendor) {"
   ]
  ]
 }
];

if (!existsSync('package.json') || !CHECK()) {
  console.error(WRONG_FOLDER);
  process.exit(1);
}

const ROOT = typeof ROOT_DIR === 'function' ? ROOT_DIR() : '.';
const at = (f) => (ROOT === '.' ? f : join(ROOT, f));
const backupDir = join('.update-backup', new Date().toISOString().replace(/[:.]/g, '-'));
let changedFiles = 0, problems = 0;

for (const { file: rel, marker, doneIf = [], edits } of PATCHES) {
  const file = at(rel);
  if (!existsSync(file)) { console.log('  MISSING  ' + file); problems++; continue; }
  const original = readFileSync(file, 'utf8');
  const crlf = original.includes('\r\n');
  let text = original.replace(/\r\n/g, '\n');
  if ([marker, ...doneIf].some((m) => m && text.includes(m))) { console.log('  already  ' + file); continue; }
  const failed = [];
  for (const [oldStr, newStr] of edits) {
    const n = text.split(oldStr).length - 1;
    if (n !== 1) { failed.push((n === 0 ? 'not found: ' : 'found ' + n + ' times: ') + oldStr.split('\n')[0].trim().slice(0, 70)); continue; }
    text = text.replace(oldStr, () => newStr);
  }
  if (failed.length) {
    problems++;
    console.log('  SKIPPED  ' + file + ' (left unchanged; it differs from the version I patched)');
    for (const f of failed) console.log('             ' + f);
    continue;
  }
  if (crlf) text = text.replace(/\n/g, '\r\n');
  const b = join(backupDir, file);
  if (!existsSync(b)) { mkdirSync(dirname(b), { recursive: true }); copyFileSync(file, b); }
  writeFileSync(file, text);
  changedFiles++;
  console.log('  updated  ' + file);
}

for (const [rel, content] of Object.entries(typeof NEW_FILES === 'undefined' ? {} : NEW_FILES)) {
  const file = rel.startsWith('supabase/') ? rel : at(rel);
  if (existsSync(file) && readFileSync(file, 'utf8') === content) { console.log('  same     ' + file); continue; }
  if (existsSync(file)) { const b = join(backupDir, file); mkdirSync(dirname(b), { recursive: true }); copyFileSync(file, b); }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  changedFiles++;
  console.log('  wrote    ' + file);
}

console.log(`\nDone: ${changedFiles} file(s) changed${problems ? `, ${problems} problem(s) above — send me that file and I'll fix it` : ''}.`);
if (changedFiles) console.log(`Old versions are saved in ${backupDir}`);
