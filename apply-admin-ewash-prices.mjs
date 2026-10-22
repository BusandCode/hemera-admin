import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin, Pricing: E-Wash pay-per-order prices (each item, ₦ per piece) and E-Wash fees
// (pickup & delivery, service charge, express) can be edited on the Pricing page.
// Needs hemera_ewash_prices.sql (keeps the payment check in step with these prices).
// Run from the ROOT of hemera-admin:  node apply-admin-ewash-prices.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "app/admin/pricing/page.tsx",
  "marker": "wash_men_shirt",
  "edits": [
   [
    "const EXTRA_PRICING_GROUPS = [\n",
    "const EXTRA_PRICING_GROUPS = [\n  {\n    title: 'E-Wash pay-per-order prices (₦ per piece) — what customers are charged',\n    keys: [\n      { key: 'wash_men_shirt', label: \"Men's Shirt\", unit: 'naira' },\n      { key: 'wash_men_trousers', label: \"Men's Trousers\", unit: 'naira' },\n      { key: 'wash_men_native', label: \"Men's Native\", unit: 'naira' },\n      { key: 'wash_men_tshirt', label: \"Men's T-shirt\", unit: 'naira' },\n      { key: 'wash_women_dress', label: \"Women's Dress\", unit: 'naira' },\n      { key: 'wash_women_blouse', label: \"Women's Blouse\", unit: 'naira' },\n      { key: 'wash_women_trousers', label: \"Women's Trousers\", unit: 'naira' },\n      { key: 'wash_women_gown', label: \"Women's Gown\", unit: 'naira' },\n      { key: 'wash_suit', label: \"Men's Suit (per piece)\", unit: 'naira' },\n      { key: 'wash_underwear', label: 'Underwear', unit: 'naira' },\n      { key: 'wash_blanket', label: 'Blanket', unit: 'naira' },\n      { key: 'wash_duvet', label: 'Duvet', unit: 'naira' },\n      { key: 'wash_curtains', label: 'Curtains', unit: 'naira' },\n    ],\n  },\n  {\n    title: 'E-Wash fees (₦ per order)',\n    keys: [\n      { key: 'laundry_dispatch_fee', label: 'Pickup & delivery fee', unit: 'naira' },\n      { key: 'laundry_service_charge', label: 'Service charge', unit: 'naira' },\n      { key: 'laundry_express_fee', label: 'Express fee', unit: 'naira' },\n    ],\n  },\n"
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
