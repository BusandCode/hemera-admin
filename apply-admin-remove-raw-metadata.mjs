import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin: remove every "Raw metadata" JSON box.
//  - Order details and Subscription details: the Raw metadata section is gone.
//  - Audit log "Details" and the user/partner Full record: shown as readable "Label: value" lines,
//    and raw metadata fields are left out.
// Run from the ROOT of hemera-admin:  node apply-admin-remove-raw-metadata.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "app/admin/audit/page.tsx",
  "marker": "ReadableDetails",
  "edits": [
   [
    "import { Button } from '@/components/ui/button';\n",
    "import { Button } from '@/components/ui/button';\nimport { ReadableDetails } from '@/components/admin/readable-details';\n"
   ],
   [
    "                  <pre className=\"max-w-md overflow-x-auto whitespace-pre-wrap break-words text-xs text-neutral-500\">\n                    {Object.keys(r.meta).length > 0 ? JSON.stringify(r.meta) : '—'}\n                  </pre>\n",
    "                  <ReadableDetails value={r.meta} className=\"max-w-md space-y-0.5 text-xs\" />\n"
   ]
  ]
 },
 {
  "file": "components/admin/full-record.tsx",
  "marker": "ReadableDetails",
  "edits": [
   [
    "import { ChevronDown, ChevronRight } from 'lucide-react';\n",
    "import { ChevronDown, ChevronRight } from 'lucide-react';\nimport { RAW_FIELD, ReadableDetails } from '@/components/admin/readable-details';\n"
   ],
   [
    "      <pre className=\"max-w-md overflow-x-auto whitespace-pre-wrap break-all rounded bg-neutral-50 p-2 text-[11px] text-neutral-700\">\n        {JSON.stringify(v, null, 2)}\n      </pre>\n",
    "      <ReadableDetails value={v} className=\"max-w-md space-y-0.5 text-[11px]\" />\n"
   ],
   [
    "  if (s.rows.length === 1) {\n    const row = s.rows[0];",
    "  if (s.rows.length === 1) {\n    const row = Object.fromEntries(Object.entries(s.rows[0]).filter(([k]) => !RAW_FIELD.test(k)));"
   ],
   [
    "  const columns = Array.from(new Set(s.rows.flatMap((r) => Object.keys(r))));",
    "  const columns = Array.from(new Set(s.rows.flatMap((r) => Object.keys(r)))).filter((c) => !RAW_FIELD.test(c));"
   ]
  ]
 }
];
const NEW_FILES = {
 "components/admin/readable-details.tsx": "// Shows a stored details object (audit info, nested record fields) as short \"Label: value\" lines\n// instead of raw JSON. Raw metadata fields themselves are never shown in admin.\n\n/** Fields that only hold raw technical data; admin pages leave them out. */\nexport const RAW_FIELD = /^(metadata|meta|raw(_.*)?|.*_json|payload|raw_response|provider_response)$/i;\n\nexport function humanLabel(key: string) {\n  const text = key\n    .replace(/_kobo$/, '')\n    .replace(/_/g, ' ')\n    .replace(/\\bid\\b/gi, 'ID')\n    .replace(/([a-z])([A-Z])/g, '$1 $2')\n    .trim();\n  return text.charAt(0).toUpperCase() + text.slice(1);\n}\n\nconst ISO_DATE = /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}/;\n\nexport function readableValue(key: string, v: unknown): string {\n  if (v === null || v === undefined || v === '') return '—';\n  if (typeof v === 'boolean') return v ? 'Yes' : 'No';\n  if (typeof v === 'number' && /_kobo$/.test(key)) {\n    return '₦' + (v / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });\n  }\n  if (typeof v === 'string' && ISO_DATE.test(v)) {\n    const d = new Date(v);\n    if (!Number.isNaN(d.getTime())) {\n      return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });\n    }\n  }\n  if (Array.isArray(v)) {\n    if (v.every((x) => x === null || typeof x !== 'object')) return v.map(String).join(', ') || '—';\n    return `${v.length} item${v.length === 1 ? '' : 's'}`;\n  }\n  if (typeof v === 'object') {\n    const n = Object.keys(v as object).length;\n    return n ? `${n} detail${n === 1 ? '' : 's'}` : '—';\n  }\n  return String(v);\n}\n\n/** Turns { a: 1, b: { c: 2 } } into [[\"A\", \"1\"], [\"B › C\", \"2\"]], skipping raw fields. */\nexport function readableEntries(value: unknown, prefix = '', depth = 0): [string, string][] {\n  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];\n  const out: [string, string][] = [];\n  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {\n    if (RAW_FIELD.test(k)) continue;\n    const label = prefix ? `${prefix} › ${humanLabel(k)}` : humanLabel(k);\n    if (v && typeof v === 'object' && !Array.isArray(v) && depth < 1) {\n      out.push(...readableEntries(v, label, depth + 1));\n    } else {\n      out.push([label, readableValue(k, v)]);\n    }\n  }\n  return out;\n}\n\nexport function ReadableDetails({ value, className }: { value: unknown; className?: string }) {\n  const entries = readableEntries(value);\n  if (entries.length === 0) return <span className=\"text-neutral-400\">—</span>;\n  return (\n    <dl className={className ?? 'space-y-0.5 text-xs'}>\n      {entries.map(([k, v]) => (\n        <div key={k} className=\"flex flex-wrap gap-x-1.5\">\n          <dt className=\"text-neutral-500\">{k}:</dt>\n          <dd className=\"break-words text-neutral-800\">{v}</dd>\n        </div>\n      ))}\n    </dl>\n  );\n}\n"
};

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

// Remove the "Raw metadata" card (the <div> holding that heading and its JSON box).
for (const rel of ['app/admin/orders/[id]/page.tsx', 'app/admin/subscribers/[id]/page.tsx']) {
  const file = at(rel);
  if (!existsSync(file)) { console.log('  MISSING  ' + file); problems++; continue; }
  const original = readFileSync(file, 'utf8');
  const crlf = original.includes('\r\n');
  const lines = original.replace(/\r\n/g, '\n').split('\n');
  const h = lines.findIndex((l) => /Raw metadata/i.test(l));
  if (h < 0) { console.log('  already  ' + file); continue; }
  let s = h;
  while (s >= 0 && !/^\s*<div\b/.test(lines[s])) s--;
  const indent = s >= 0 ? lines[s].match(/^\s*/)[0] : null;
  let e = h;
  while (indent !== null && e < lines.length && !(lines[e].startsWith(indent + '</div>') && lines[e].trim() === '</div>')) e++;
  if (s < 0 || e >= lines.length || h - s > 4 || e - h > 8) { console.log('  SKIPPED  ' + file + ' (could not find the Raw metadata card)'); problems++; continue; }
  lines.splice(s, e - s + 1);
  if (lines[s - 1] !== undefined && lines[s - 1].trim() === '' && (lines[s] === undefined || lines[s].trim() === '' || /^\s*<\//.test(lines[s]))) lines.splice(s - 1, 1);
  let text = lines.join('\n');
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
