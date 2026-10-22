import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin, Users: partner accounts show partner details.
//  - No gender for partners; phone, photo (business logo), address and location come from the
//    business when the account has no customer details.
//  - The user page shows business name, owner, business email, address, type and status, with an
//    "Open partner page" button instead of the customer wallet.
//  - Also fixes partner phone numbers not loading (wrong column name).
// Run from the ROOT of hemera-admin:  node apply-admin-partner-users.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "app/api/admin/users/[id]/route.ts",
  "marker": "kind_label",
  "edits": [
   [
    "    const { data: vendorRow } = await db\n      .from('vendors')\n      .select('business_name, phone')\n      .eq('user_id', id)\n      .maybeSingle();\n\n    const profile = profileResult.data ?? {\n      id,\n      full_name: (authUser?.user_metadata?.full_name as string | undefined) ?? (vendorRow as any)?.business_name ?? null,\n      phone: (vendorRow as any)?.phone ?? authUser?.phone ?? null,\n      gender: null,\n      photo_url: null,\n      created_at: authUser?.created_at,\n    };",
    "    // Partner (Hemera Business) details, used when the customer profile doesn't have them.\n    const { data: vendorRow } = await db\n      .from('vendors')\n      .select('id, business_name, category, status, business_phone, business_email, address, state, lga, logo_url, created_at')\n      .eq('user_id', id)\n      .maybeSingle();\n    const v = (vendorRow ?? null) as any;\n\n    const profile = profileResult.data ?? {\n      id,\n      full_name: (authUser?.user_metadata?.full_name as string | undefined) ?? v?.business_name ?? null,\n      phone: v?.business_phone ?? authUser?.phone ?? null,\n      gender: null,\n      photo_url: null,\n      created_at: authUser?.created_at ?? v?.created_at,\n    };"
   ],
   [
    "        phone: profile.phone,\n        gender: profile.gender,\n        photo_url: profile.photo_url,\n        state: defaultAddr?.state ?? null,\n        lga: defaultAddr?.lga ?? null,",
    "        phone: profile.phone || v?.business_phone || null,\n        gender: v ? null : profile.gender,\n        photo_url: profile.photo_url || v?.logo_url || null,\n        // Partners: their business location when they have no saved delivery address.\n        state: defaultAddr?.state ?? v?.state ?? null,\n        lga: defaultAddr?.lga ?? v?.lga ?? null,\n        address: v?.address ?? null,"
   ],
   [
    "      addresses,\n      recent_orders:",
    "      partner: v\n        ? {\n            id: v.id,\n            business_name: v.business_name,\n            category: v.category,\n            kind_label: v.category === 'ewash' ? 'E-Wash' : 'E-Chop',\n            status: v.status,\n            business_email: v.business_email || null,\n            business_phone: v.business_phone || null,\n            address: v.address || null,\n            state: v.state || null,\n            lga: v.lga || null,\n            logo_url: v.logo_url || null,\n          }\n        : null,\n      addresses,\n      recent_orders:"
   ]
  ]
 },
 {
  "file": "app/api/admin/users/route.ts",
  "marker": "partners never enter a gender",
  "edits": [
   [
    "      db.from('vendors').select('user_id, business_name, phone'),",
    "      db.from('vendors').select('user_id, business_name, business_phone, state, lga, logo_url'),"
   ],
   [
    "        phone: p?.phone ?? v?.phone ?? (u.phone as string | undefined) ?? null,\n        gender: p?.gender ?? null,\n        photo_url: p?.photo_url ?? null,\n        state: null as string | null,\n        lga: null as string | null,",
    "        phone: p?.phone || v?.business_phone || (u.phone as string | undefined) || null,\n        gender: v ? null : p?.gender ?? null,          // partners never enter a gender\n        photo_url: p?.photo_url || v?.logo_url || null,\n        business_name: (v?.business_name as string | undefined) ?? null,\n        state: null as string | null,\n        lga: null as string | null,"
   ],
   [
    "      for (const r of pageRows) {\n        r.wallet_balance_kobo = walletBy.get(r.id) ?? 0;\n        r.state = addrBy.get(r.id)?.state ?? null;\n        r.lga = addrBy.get(r.id)?.lga ?? null;\n      }",
    "      for (const r of pageRows) {\n        const v = vendorBy.get(r.id);\n        r.wallet_balance_kobo = walletBy.get(r.id) ?? 0;\n        // Partners without a saved address use their business location.\n        r.state = addrBy.get(r.id)?.state ?? v?.state ?? null;\n        r.lga = addrBy.get(r.id)?.lga ?? v?.lga ?? null;\n      }"
   ]
  ]
 },
 {
  "file": "app/admin/users/page.tsx",
  "marker": "business_name?: string | null",
  "edits": [
   [
    "                  <div className=\"text-xs capitalize text-neutral-500\">\n                    {u.gender ?? '—'}\n                  </div>",
    "                  <div className=\"text-xs capitalize text-neutral-500\">\n                    {(u as { business_name?: string | null }).business_name ?? u.gender ?? '—'}\n                  </div>"
   ]
  ]
 },
 {
  "file": "app/admin/users/[id]/page.tsx",
  "marker": "Open partner page",
  "edits": [
   [
    "  const { user, addresses, recent_orders, recent_payments } = data;\n",
    "  const { user, addresses, recent_orders, recent_payments } = data;\n  // Partner (Hemera Business) accounts: show business details, not customer ones like gender.\n  const partner = (data as { partner?: PartnerInfo | null }).partner ?? null;\n  const photo = (user as { photo_url?: string | null }).photo_url ?? null;\n  const showCustomerCards =\n    !partner || addresses.length > 0 || recent_orders.length > 0 || recent_payments.length > 0;\n"
   ],
   [
    "          <div className=\"flex h-14 w-14 items-center justify-center rounded-full bg-[#E23A2E] text-lg font-bold text-white\">\n            {(user.full_name ?? 'U')\n              .split(' ')\n              .map((w) => w[0])\n              .join('')\n              .slice(0, 2)\n              .toUpperCase()}\n          </div>\n          <div className=\"flex-1\">\n            <h1 className=\"text-xl font-semibold text-neutral-900\">\n              {user.full_name ?? 'Unnamed user'}\n            </h1>\n            <p className=\"text-sm text-neutral-500\">{user.email ?? '—'}</p>",
    "          {photo ? (\n            // eslint-disable-next-line @next/next/no-img-element\n            <img src={photo} alt=\"\" className={`h-14 w-14 object-cover ${partner ? 'rounded-xl' : 'rounded-full'}`} />\n          ) : (\n            <div className={`flex h-14 w-14 items-center justify-center bg-[#E23A2E] text-lg font-bold text-white ${partner ? 'rounded-xl' : 'rounded-full'}`}>\n              {((partner?.business_name ?? user.full_name) ?? 'U')\n                .split(' ')\n                .map((w) => w[0])\n                .join('')\n                .slice(0, 2)\n                .toUpperCase()}\n            </div>\n          )}\n          <div className=\"flex-1\">\n            <h1 className=\"text-xl font-semibold text-neutral-900\">\n              {partner?.business_name ?? user.full_name ?? 'Unnamed user'}\n            </h1>\n            <p className=\"text-sm text-neutral-500\">\n              {partner ? `${user.full_name ?? 'Owner'} · ${user.email ?? '—'}` : user.email ?? '—'}\n            </p>"
   ],
   [
    "            <div className=\"mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm\">\n              <div>\n                <span className=\"text-neutral-500\">Phone: </span>\n                <span className=\"text-neutral-900\">{user.phone ?? '—'}</span>\n              </div>\n              <div>\n                <span className=\"text-neutral-500\">Gender: </span>\n                <span className=\"text-neutral-900 capitalize\">\n                  {user.gender ?? '—'}\n                </span>\n              </div>",
    "            <div className=\"mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm\">\n              <div>\n                <span className=\"text-neutral-500\">Phone: </span>\n                <span className=\"text-neutral-900\">{user.phone ?? '—'}</span>\n              </div>\n              {partner ? (\n                <>\n                  <div>\n                    <span className=\"text-neutral-500\">Business email: </span>\n                    <span className=\"text-neutral-900\">{partner.business_email ?? '—'}</span>\n                  </div>\n                  <div>\n                    <span className=\"text-neutral-500\">Address: </span>\n                    <span className=\"text-neutral-900\">{partner.address ?? '—'}</span>\n                  </div>\n                  <div>\n                    <span className=\"text-neutral-500\">Partner: </span>\n                    <span className=\"text-neutral-900 capitalize\">{partner.kind_label} · {partner.status}</span>\n                  </div>\n                </>\n              ) : (\n                <div>\n                  <span className=\"text-neutral-500\">Gender: </span>\n                  <span className=\"text-neutral-900 capitalize\">\n                    {user.gender ?? '—'}\n                  </span>\n                </div>\n              )}"
   ],
   [
    "          <div className=\"text-right\">\n            <p className=\"text-xs uppercase tracking-wider text-neutral-500\">\n              Wallet\n            </p>\n            <p className=\"text-2xl font-semibold text-neutral-900\">\n              {formatNaira(user.wallet_balance_kobo)}\n            </p>\n          </div>",
    "          {partner ? (\n            <Link\n              href={`/admin/partners/${partner.category === 'ewash' ? 'ewash' : 'echop'}/${partner.id}`}\n              className=\"shrink-0 rounded-lg bg-[#0B1020] px-4 py-2 text-sm font-medium text-white hover:bg-[#1C2440]\"\n            >\n              Open partner page\n            </Link>\n          ) : (\n            <div className=\"text-right\">\n              <p className=\"text-xs uppercase tracking-wider text-neutral-500\">\n                Wallet\n              </p>\n              <p className=\"text-2xl font-semibold text-neutral-900\">\n                {formatNaira(user.wallet_balance_kobo)}\n              </p>\n            </div>\n          )}"
   ],
   [
    "      <div className=\"grid gap-6 lg:grid-cols-2\">\n        <Card title=\"Addresses\">",
    "      {showCustomerCards && (\n      <div className=\"grid gap-6 lg:grid-cols-2\">\n        <Card title=\"Addresses\">"
   ],
   [
    "          )}\n        </Card>\n      </div>\n\n      <div className=\"space-y-3\">",
    "          )}\n        </Card>\n      </div>\n      )}\n\n      <div className=\"space-y-3\">"
   ],
   [
    "function Card({",
    "type PartnerInfo = {\n  id: string;\n  business_name: string | null;\n  category: string | null;\n  kind_label: string;\n  status: string | null;\n  business_email: string | null;\n  business_phone: string | null;\n  address: string | null;\n  state: string | null;\n  lga: string | null;\n  logo_url: string | null;\n};\n\nfunction Card({"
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
