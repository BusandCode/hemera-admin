import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin: multi-restaurant checkout.
//  - Payment and order pages show how each E-Chop payment was split between restaurants
//    (customer paid, fees, discount, commission, what each restaurant gets, what Hemera keeps).
//  - Partner earnings use what the restaurant is owed (food minus commission).
//  - Pricing page: "Hemera commission on food (%)".
// Run from the ROOT of hemera-admin (the folder with package.json):
//   node apply-multi-restaurant-admin.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "lib/admin/vendors.ts",
  "marker": "payout_kobo",
  "edits": [
   [
    "  orders: { total_kobo: number | string | null; status: string | null }[],",
    "  orders: { total_kobo: number | string | null; payout_kobo?: number | string | null; status: string | null }[],"
   ],
   [
    "    if (toStage(o.status) === 'delivered') earnedKobo += Number(o.total_kobo ?? 0);",
    "    // What the partner is owed (food minus commission); older orders use the order total.\n    if (toStage(o.status) === 'delivered') earnedKobo += Number(o.payout_kobo ?? o.total_kobo ?? 0);"
   ]
  ]
 },
 {
  "file": "app/api/admin/partners/[id]/route.ts",
  "marker": "payout_kobo",
  "edits": [
   [
    "        .select('id, order_type, status, total_kobo, metadata, created_at')\n        .eq('vendor_id', v.id)",
    "        .select('id, order_type, status, total_kobo, payout_kobo, metadata, created_at')\n        .eq('vendor_id', v.id)"
   ]
  ]
 },
 {
  "file": "app/admin/payments/[id]/page.tsx",
  "marker": "CheckoutSplit",
  "edits": [
   [
    "import { formatNaira, formatDateTime } from '@/lib/utils';",
    "import { formatNaira, formatDateTime } from '@/lib/utils';\nimport { CheckoutSplit } from '@/components/admin/checkout-split';"
   ],
   [
    "        </div>\n      </div>\n    </div>\n  );\n}\n\nfunction Field",
    "        </div>\n      </div>\n\n      {payment.tx_ref && <CheckoutSplit txRef={payment.tx_ref} />}\n    </div>\n  );\n}\n\nfunction Field"
   ]
  ]
 },
 {
  "file": "app/admin/orders/[id]/page.tsx",
  "marker": "CheckoutSplit",
  "edits": [
   [
    "import { formatNaira, formatDateTime } from '@/lib/utils';",
    "import { formatNaira, formatDateTime } from '@/lib/utils';\nimport { CheckoutSplit } from '@/components/admin/checkout-split';"
   ],
   [
    "      <div className=\"rounded-xl border border-neutral-200 bg-white p-6\">\n        <h2 className=\"mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500\">\n          Change status",
    "      {(order.metadata as any)?.checkout_ref && (order.metadata as any)?.tx_ref ? (\n        <CheckoutSplit txRef={String((order.metadata as any).tx_ref)} highlightOrderId={order.id} />\n      ) : null}\n\n      <div className=\"rounded-xl border border-neutral-200 bg-white p-6\">\n        <h2 className=\"mb-4 text-sm font-semibold uppercase tracking-wider text-neutral-500\">\n          Change status"
   ]
  ]
 },
 {
  "file": "app/admin/pricing/page.tsx",
  "marker": "ALL_PRICING_GROUPS",
  "edits": [
   [
    "function FeesPanel() {\n",
    "// Hemera's commission on E-Chop food, taken from what each restaurant is owed.\n// Added here in case the shared pricing list doesn't have it yet.\nconst ALL_PRICING_GROUPS = (\n  PRICING_GROUPS.some((g) => g.keys.some((k) => (k as { key: string }).key === 'echop_commission_percent'))\n    ? PRICING_GROUPS\n    : [\n        ...PRICING_GROUPS,\n        {\n          title: 'E-Chop restaurant settlement',\n          keys: [{ key: 'echop_commission_percent', label: 'Hemera commission on food (%)', unit: 'percent' }],\n        },\n      ]\n) as unknown as typeof PRICING_GROUPS;\n\nfunction FeesPanel() {\n"
   ],
   [
    "      {PRICING_GROUPS.map((group) => (",
    "      {ALL_PRICING_GROUPS.map((group) => ("
   ]
  ]
 },
 {
  "file": "lib/admin/full-record.ts",
  "marker": "key: 'checkouts'",
  "edits": [
   [
    "    reference: meta.ref ?? null,\n",
    "    reference: meta.ref ?? null,\n    restaurant: meta.store_name ?? null,\n    checkout: meta.checkout_ref ?? null,\n"
   ],
   [
    "    { key: 'transactions', title: 'E-Plan transactions',",
    "    { key: 'checkouts', title: 'E-Chop checkouts (payment split by restaurant)', group: 'customer', table: 'checkouts', column: 'user_id', value: userId, order: 'created_at', limit: 50 },\n    { key: 'transactions', title: 'E-Plan transactions',"
   ]
  ]
 }
];
const NEW_FILES = {
 "lib/admin/checkouts.ts": "// Central record of an E-Chop payment and how it was split between restaurants.\n// One payment (tx_ref) → one row in `checkouts` → one order per restaurant.\n\nexport type CheckoutOrder = {\n  id: string;\n  ref: string | null;\n  restaurant: string;\n  status: string | null;\n  items: number;\n  food_kobo: number;          // the restaurant's food (orders.total_kobo)\n  commission_kobo: number;\n  restaurant_gets_kobo: number; // orders.payout_kobo\n  customer_share_kobo: number;  // the customer's payment for this restaurant (food + delivery + share of fees)\n  has_partner: boolean;\n};\n\nexport type CheckoutSplit = {\n  checkout: {\n    id: string;\n    ref: string;\n    tx_ref: string;\n    status: string;\n    paid_kobo: number;\n    items_kobo: number;\n    delivery_kobo: number;\n    service_kobo: number;\n    discount_kobo: number;\n    adjust_kobo: number;\n    commission_kobo: number;\n    restaurants_kobo: number;\n    platform_kobo: number;\n    restaurant_count: number;\n    commission_percent: number;\n    created_at: string;\n  } | null;\n  orders: CheckoutOrder[];\n  pending: { status: string; error: string | null } | null;\n};\n\nconst n = (v: unknown) => Number(v ?? 0) || 0;\n\nexport async function getCheckoutSplit(db: any, txRef: string): Promise<CheckoutSplit> {\n  const [checkoutRes, ordersRes, pendingRes] = await Promise.all([\n    db.from('checkouts').select('*').eq('tx_ref', txRef).maybeSingle(),\n    db\n      .from('orders')\n      .select('id, status, total_kobo, payout_kobo, vendor_id, metadata, created_at')\n      .eq('metadata->>tx_ref', txRef)\n      .order('created_at', { ascending: true }),\n    db.from('pending_orders').select('status, error').eq('tx_ref', txRef).maybeSingle(),\n  ]);\n\n  const c = checkoutRes.error ? null : checkoutRes.data;\n  const orders: CheckoutOrder[] = ((ordersRes.data ?? []) as any[]).map((o) => {\n    const m = (o.metadata ?? {}) as Record<string, any>;\n    const lines = Array.isArray(m.lines) ? m.lines : [];\n    return {\n      id: o.id,\n      ref: m.ref ?? null,\n      restaurant: String(m.store_name ?? m.title ?? 'Order'),\n      status: o.status,\n      items: lines.reduce((s: number, l: any) => s + (Number(l?.qty) || 1), 0),\n      food_kobo: n(o.total_kobo),\n      commission_kobo: Math.round(n(m.commission) * 100),\n      restaurant_gets_kobo: o.payout_kobo == null ? n(o.total_kobo) : n(o.payout_kobo),\n      customer_share_kobo: m.total != null ? Math.round(n(m.total) * 100) : n(o.total_kobo),\n      has_partner: !!o.vendor_id,\n    };\n  });\n\n  return {\n    checkout: c\n      ? {\n          id: c.id,\n          ref: c.ref,\n          tx_ref: c.tx_ref,\n          status: c.status,\n          paid_kobo: n(c.paid_kobo),\n          items_kobo: n(c.items_kobo),\n          delivery_kobo: n(c.delivery_kobo),\n          service_kobo: n(c.service_kobo),\n          discount_kobo: n(c.discount_kobo),\n          adjust_kobo: n(c.adjust_kobo),\n          commission_kobo: n(c.commission_kobo),\n          restaurants_kobo: n(c.restaurants_kobo),\n          platform_kobo: n(c.platform_kobo),\n          restaurant_count: n(c.restaurant_count),\n          commission_percent: n(c.commission_percent),\n          created_at: c.created_at,\n        }\n      : null,\n    orders,\n    pending: pendingRes.error || !pendingRes.data ? null : pendingRes.data,\n  };\n}\n",
 "app/api/admin/checkouts/route.ts": "import { NextResponse, type NextRequest } from 'next/server';\nimport { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';\nimport { getCheckoutSplit } from '@/lib/admin/checkouts';\n\n// GET /api/admin/checkouts?tx_ref=...  → the payment, its split per restaurant, and the orders.\nexport async function GET(request: NextRequest) {\n  try {\n    const admin = await getRequestAdmin();\n    requireAdminOrThrow(admin);\n\n    const txRef = (new URL(request.url).searchParams.get('tx_ref') ?? '').trim();\n    if (!txRef) return NextResponse.json({ error: 'tx_ref is required' }, { status: 400 });\n\n    return NextResponse.json(await getCheckoutSplit(adminClient(), txRef));\n  } catch (err) {\n    if (err instanceof Response) return err;\n    console.error('[checkout split]', err);\n    return NextResponse.json({ error: 'Internal error' }, { status: 500 });\n  }\n}\n",
 "components/admin/checkout-split.tsx": "'use client';\n\n// One E-Chop payment and how it was split: the customer's total, fees, Hemera's share,\n// and one row per restaurant order with what that restaurant is owed.\nimport Link from 'next/link';\nimport { useQuery } from '@tanstack/react-query';\nimport { formatNaira } from '@/lib/utils';\nimport type { CheckoutSplit as Split } from '@/lib/admin/checkouts';\n\nfunction statusLabel(s: string | null) {\n  const t = String(s ?? '').replace(/[_-]+/g, ' ').trim();\n  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '—';\n}\n\nexport function CheckoutSplit({ txRef, highlightOrderId }: { txRef: string; highlightOrderId?: string }) {\n  const { data, isLoading, error } = useQuery({\n    queryKey: ['checkout-split', txRef],\n    queryFn: async () => {\n      const res = await fetch(`/api/admin/checkouts?tx_ref=${encodeURIComponent(txRef)}`, {\n        credentials: 'same-origin',\n      });\n      const body = await res.json().catch(() => ({}));\n      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);\n      return body as Split;\n    },\n    enabled: !!txRef,\n  });\n\n  if (isLoading) return <div className=\"text-sm text-neutral-500\">Loading payment split…</div>;\n  if (error) return <div className=\"text-sm text-red-600\">{(error as Error).message}</div>;\n  if (!data || (!data.checkout && data.orders.length === 0 && !data.pending)) return null;\n\n  const c = data.checkout;\n\n  return (\n    <div className=\"rounded-xl border border-neutral-200 bg-white p-5\">\n      <div className=\"mb-4 flex flex-wrap items-baseline justify-between gap-2\">\n        <h2 className=\"text-sm font-semibold uppercase tracking-wider text-neutral-500\">\n          Payment split by restaurant\n        </h2>\n        {c && (\n          <span className=\"text-xs text-neutral-500\">\n            Checkout <span className=\"font-mono\">{c.ref}</span> · {c.restaurant_count} restaurant\n            {c.restaurant_count === 1 ? '' : 's'}\n          </span>\n        )}\n      </div>\n\n      {data.pending?.status === 'failed' && (\n        <div className=\"mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800\">\n          The orders for this payment could not be created automatically: {data.pending.error ?? 'unknown reason'}\n        </div>\n      )}\n\n      {c && (\n        <dl className=\"mb-5 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-5\">\n          <Item label=\"Customer paid\" value={formatNaira(c.paid_kobo)} strong />\n          <Item label=\"Food (all restaurants)\" value={formatNaira(c.items_kobo)} />\n          <Item label=\"Delivery fees\" value={formatNaira(c.delivery_kobo)} />\n          <Item label=\"Service fee\" value={formatNaira(c.service_kobo)} />\n          <Item label=\"Discount\" value={c.discount_kobo ? `−${formatNaira(c.discount_kobo)}` : '—'} />\n          <Item label={`Commission (${c.commission_percent}%)`} value={formatNaira(c.commission_kobo)} />\n          <Item label=\"Owed to restaurants\" value={formatNaira(c.restaurants_kobo)} strong />\n          <Item label=\"Hemera keeps\" value={formatNaira(c.platform_kobo)} strong />\n          {c.adjust_kobo !== 0 && (\n            <Item label=\"Paid vs expected\" value={`${c.adjust_kobo > 0 ? '+' : '−'}${formatNaira(Math.abs(c.adjust_kobo))}`} />\n          )}\n        </dl>\n      )}\n\n      {data.orders.length > 0 && (\n        <div className=\"overflow-x-auto rounded-lg border border-neutral-200\">\n          <table className=\"min-w-full text-sm\">\n            <thead>\n              <tr className=\"bg-neutral-50 text-left text-xs uppercase tracking-wider text-neutral-500\">\n                <th className=\"px-3 py-2 font-medium\">Restaurant order</th>\n                <th className=\"px-3 py-2 font-medium\">Status</th>\n                <th className=\"px-3 py-2 text-right font-medium\">Items</th>\n                <th className=\"px-3 py-2 text-right font-medium\">Food</th>\n                <th className=\"px-3 py-2 text-right font-medium\">Commission</th>\n                <th className=\"px-3 py-2 text-right font-medium\">Restaurant gets</th>\n                <th className=\"px-3 py-2 text-right font-medium\">Customer paid for this</th>\n              </tr>\n            </thead>\n            <tbody>\n              {data.orders.map((o) => (\n                <tr\n                  key={o.id}\n                  className={`border-t border-neutral-100 ${o.id === highlightOrderId ? 'bg-amber-50/60' : ''}`}\n                >\n                  <td className=\"px-3 py-2\">\n                    <Link href={`/admin/orders/${o.id}`} className=\"font-medium text-neutral-900 hover:underline\">\n                      {o.restaurant}\n                    </Link>\n                    <span className=\"block font-mono text-xs text-neutral-500\">{o.ref ?? o.id.slice(0, 8)}</span>\n                    {!o.has_partner && (\n                      <span className=\"block text-xs text-amber-700\">Not linked to a partner — assign it manually</span>\n                    )}\n                  </td>\n                  <td className=\"px-3 py-2\">{statusLabel(o.status)}</td>\n                  <td className=\"px-3 py-2 text-right\">{o.items}</td>\n                  <td className=\"px-3 py-2 text-right\">{formatNaira(o.food_kobo)}</td>\n                  <td className=\"px-3 py-2 text-right\">{formatNaira(o.commission_kobo)}</td>\n                  <td className=\"px-3 py-2 text-right font-medium\">{formatNaira(o.restaurant_gets_kobo)}</td>\n                  <td className=\"px-3 py-2 text-right\">{formatNaira(o.customer_share_kobo)}</td>\n                </tr>\n              ))}\n            </tbody>\n          </table>\n        </div>\n      )}\n    </div>\n  );\n}\n\nfunction Item({ label, value, strong }: { label: string; value: string; strong?: boolean }) {\n  return (\n    <div>\n      <dt className=\"text-xs uppercase tracking-wider text-neutral-500\">{label}</dt>\n      <dd className={`mt-0.5 ${strong ? 'font-semibold text-neutral-900' : 'text-neutral-800'}`}>{value}</dd>\n    </div>\n  );\n}\n"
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
