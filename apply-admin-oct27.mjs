import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin (2026-10-27):
//  - Deleting a partner keeps them (soft delete). E-Chop / E-Wash pages get a "Deleted" tab with
//    Restore. Partners erased by the old Delete button are listed there too.
//  - "At the laundry" (and other E-Wash steps) no longer show as Pending.
//  - Dashboard: E-Wash plan purchases are no longer counted as orders.
//  - New "Product Review" page: approve or reject products partners add or change.
//  - Customer address / email now come from the private order_contacts table (Dispatch, Orders).
// Needs hemera_partner_privacy_reviews.sql. Run from the ROOT of hemera-admin:  node apply-admin-oct27.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "app/api/admin/partners/[id]/route.ts",
  "marker": "deleted_at: new Date().toISOString()",
  "edits": [
   [
    "    const { error } = await db.from('vendors').delete().eq('id', id);\n    if (error) {\n      return NextResponse.json(\n        { error: `Could not delete: ${error.message}. Suspend the partner instead.` },\n        { status: 500 },\n      );\n    }",
    "    // Soft delete: the partner is kept (marked deleted + suspended) so they can be restored.\n    // Hemera Business shows them \"Account suspended\". They appear under the Deleted tab.\n    const { error } = await db\n      .from('vendors')\n      .update({ deleted_at: new Date().toISOString(), status: 'suspended', accepting_orders: false })\n      .eq('id', id);\n    if (error) {\n      return NextResponse.json(\n        {\n          error: /deleted_at/.test(error.message)\n            ? 'Run the latest database update (hemera_partner_privacy_reviews.sql) first.'\n            : `Could not delete: ${error.message}`,\n        },\n        { status: 500 },\n      );\n    }"
   ],
   [
    "    const [auth, ordersRes, payoutsRes, banksRes, storeRes] = await Promise.all([",
    "    const { data: delRow } = await db.from('vendors').select('deleted_at').eq('id', v.id).maybeSingle();\n    const deletedAt: string | null = (delRow as any)?.deleted_at ?? null;\n\n    const [auth, ordersRes, payoutsRes, banksRes, storeRes] = await Promise.all(["
   ],
   [
    "        user_id: v.user_id,\n",
    "        user_id: v.user_id,\n        deleted_at: deletedAt,\n"
   ]
  ]
 },
 {
  "file": "app/api/admin/partners/route.ts",
  "marker": "hemera_removed_partners",
  "edits": [
   [
    "    const status = (searchParams.get('status') ?? 'all') as 'all' | 'active' | 'suspended';",
    "    const status = (searchParams.get('status') ?? 'all') as 'all' | 'active' | 'suspended' | 'deleted';"
   ],
   [
    "    let query = db.from('vendors').select(VENDOR_COLUMNS).eq('category', type);\n    if (status === 'active') query = query.eq('status', 'active');\n    else if (status === 'suspended') query = query.eq('status', 'suspended');\n    else query = query.in('status', ['active', 'suspended']);",
    "    let query = db.from('vendors').select(`${VENDOR_COLUMNS}, deleted_at`).eq('category', type);\n    if (status === 'deleted') query = query.not('deleted_at', 'is', null);\n    else {\n      query = query.is('deleted_at', null);\n      if (status === 'active') query = query.eq('status', 'active');\n      else if (status === 'suspended') query = query.eq('status', 'suspended');\n      else query = query.in('status', ['active', 'suspended']);\n    }"
   ],
   [
    "        approved_at: v.approved_at,\n        created_at: v.created_at,\n      };\n    });\n",
    "        approved_at: v.approved_at,\n        created_at: v.created_at,\n        deleted_at: ((v as any).deleted_at as string | null) ?? null,\n        removed: false,\n      };\n    });\n\n    // Deleted tab: also partners erased by the old Delete button (login kept, business record gone).\n    if (status === 'deleted') {\n      const { data: gone } = await db\n        .from('hemera_removed_partners')\n        .select('user_id, email, business_name, category, removed_at')\n        .order('removed_at', { ascending: false });\n      const want = type === 'ewash' ? 'wash' : 'chop';\n      for (const g of (gone ?? []) as any[]) {\n        const cat = String(g.category ?? '').toLowerCase();\n        if (cat && !cat.includes(want)) continue;\n        if (search && !String(g.business_name ?? g.email ?? '').toLowerCase().includes(search.toLowerCase())) continue;\n        rows.push({\n          id: `removed:${g.user_id}`,\n          user_id: g.user_id,\n          name: g.business_name || g.email || 'Partner',\n          type,\n          status: 'deleted',\n          email: g.email ?? null,\n          phone: null,\n          state: null,\n          lga: null,\n          logo_url: null,\n          open_now: false,\n          is_active: false,\n          store_status: null,\n          menu_item_count: 0,\n          approved_at: null,\n          created_at: g.removed_at,\n          deleted_at: g.removed_at,\n          removed: true,\n        } as any);\n      }\n    }\n"
   ]
  ]
 },
 {
  "file": "lib/queries/vendor-partners.ts",
  "marker": "restore = useMutation",
  "edits": [
   [
    "export type PartnerStatus = 'pending' | 'active' | 'suspended' | 'rejected';",
    "export type PartnerStatus = 'pending' | 'active' | 'suspended' | 'rejected' | 'deleted';"
   ],
   [
    "  approved_at: string | null;\n  created_at: string;\n};\n\nexport type PartnerDetail",
    "  approved_at: string | null;\n  created_at: string;\n  /** Set when the partner was deleted (they can be restored). */\n  deleted_at?: string | null;\n  /** Erased by the old Delete button: can't be restored, only allowed to register again. */\n  removed?: boolean;\n  user_id?: string;\n};\n\nexport type PartnerDetail"
   ],
   [
    "    rejection_reason: string | null;\n    approved_at: string | null;\n    created_at: string;\n  };",
    "    rejection_reason: string | null;\n    approved_at: string | null;\n    created_at: string;\n    deleted_at?: string | null;\n  };"
   ],
   [
    "  status: 'all' | 'active' | 'suspended';\n  search: string;",
    "  status: 'all' | 'active' | 'suspended' | 'deleted';\n  search: string;"
   ],
   [
    "  return { setActive, setAccepting, remove, setPayoutStatus, reviewStore };",
    "  const restore = useMutation({\n    mutationFn: () => api(`/api/admin/partners/${id}/restore`, { method: 'POST' }),\n    onSuccess: refresh,\n  });\n\n  return { setActive, setAccepting, remove, restore, setPayoutStatus, reviewStore };"
   ]
  ]
 },
 {
  "file": "components/admin/vendor-partners-list.tsx",
  "marker": "Let them register again",
  "edits": [
   [
    "import { useState } from 'react';\nimport Link from 'next/link';\nimport { Search } from 'lucide-react';",
    "import { useState } from 'react';\nimport Link from 'next/link';\nimport { Search } from 'lucide-react';\nimport { useQueryClient } from '@tanstack/react-query';\nimport { toast } from 'sonner';\nimport { confirmDialog } from '@/lib/confirm';"
   ],
   [
    "const STATUS_TABS = ['all', 'active', 'suspended'] as const;",
    "const STATUS_TABS = ['all', 'active', 'suspended', 'deleted'] as const;"
   ],
   [
    "  const isEchop = type === 'echop';\n",
    "  const isEchop = type === 'echop';\n  const qc = useQueryClient();\n  const [busyId, setBusyId] = useState<string | null>(null);\n\n  async function call(id: string, url: string, method: string, done: string) {\n    setBusyId(id);\n    try {\n      const res = await fetch(url, { method, credentials: 'same-origin' });\n      const body = await res.json().catch(() => ({}));\n      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);\n      toast.success(done);\n      await qc.invalidateQueries();\n    } catch (e) {\n      toast.error(e instanceof Error ? e.message : 'Something went wrong.');\n    } finally {\n      setBusyId(null);\n    }\n  }\n\n  async function restore(p: { id: string; name: string }) {\n    const ok = await confirmDialog({\n      title: `Restore ${p.name}?`,\n      description: 'They can sign in to Hemera Business again. Taking orders stays off until it is switched on.',\n      confirmLabel: 'Restore',\n    });\n    if (ok) await call(p.id, `/api/admin/partners/${p.id}/restore`, 'POST', 'Partner restored');\n  }\n\n  async function allowAgain(p: { id: string; name: string; user_id?: string }) {\n    const ok = await confirmDialog({\n      title: `Let ${p.name} register again?`,\n      description: 'This business record was erased by the old Delete button, so it can’t be restored. They will be able to register their business again in Hemera Business (it goes to Partner Requests).',\n      confirmLabel: 'Allow',\n    });\n    if (ok && p.user_id) await call(p.id, `/api/admin/partners/removed/${p.user_id}`, 'DELETE', 'They can register again');\n  }\n"
   ],
   [
    "                  <Link\n                    href={`/admin/partners/${type}/${p.id}`}\n                    className=\"flex items-center gap-3 font-medium text-neutral-900 hover:text-[#E23A2E]\"\n                  >\n                    <Avatar name={p.name} url={p.logo_url} />\n                    {p.name}\n                  </Link>",
    "                  {p.removed ? (\n                    <span className=\"flex items-center gap-3 font-medium text-neutral-900\">\n                      <Avatar name={p.name} url={null} />\n                      {p.name}\n                    </span>\n                  ) : (\n                    <Link\n                      href={`/admin/partners/${type}/${p.id}`}\n                      className=\"flex items-center gap-3 font-medium text-neutral-900 hover:text-[#E23A2E]\"\n                    >\n                      <Avatar name={p.name} url={p.logo_url} />\n                      {p.name}\n                    </Link>\n                  )}"
   ],
   [
    "                  <StatusPill status={p.status} />",
    "                  <StatusPill status={p.deleted_at ? 'deleted' : p.status} />\n                  {p.deleted_at ? (\n                    <div className=\"mt-1.5\">\n                      <button\n                        type=\"button\"\n                        disabled={busyId === p.id}\n                        onClick={() => (p.removed ? allowAgain(p) : restore(p))}\n                        className=\"rounded-md border border-neutral-200 px-2 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50\"\n                      >\n                        {p.removed ? 'Let them register again' : 'Restore'}\n                      </button>\n                    </div>\n                  ) : null}"
   ],
   [
    "                  {p.approved_at ? formatDate(p.approved_at) : '—'}",
    "                  {p.deleted_at ? `Deleted ${formatDate(p.deleted_at)}` : p.approved_at ? formatDate(p.approved_at) : '—'}"
   ],
   [
    "                  {search || status !== 'all' ? 'No partners match your filters.' : copy.empty}",
    "                  {status === 'deleted' ? 'No deleted partners.' : search || status !== 'all' ? 'No partners match your filters.' : copy.empty}"
   ],
   [
    "    status === 'active'\n      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'\n      : status === 'pending'",
    "    status === 'active'\n      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'\n      : status === 'deleted'\n        ? 'bg-neutral-100 text-neutral-600 ring-neutral-300'\n      : status === 'pending'"
   ]
  ]
 },
 {
  "file": "app/admin/partners/[kind]/[id]/page.tsx",
  "marker": "Restore partner",
  "edits": [
   [
    "  const approved = partner.status === 'active' || partner.status === 'suspended';",
    "  const deleted = !!partner.deleted_at;\n  const approved = !deleted && (partner.status === 'active' || partner.status === 'suspended');"
   ],
   [
    "        'Their business record is removed. Their login stays. Suspend is usually the better choice.',",
    "        'They can no longer use Hemera Business (they see “Account suspended”) and customers can’t order from them. You can restore them any time from the Deleted tab.',"
   ],
   [
    "  async function payout(",
    "  async function restore() {\n    const ok = await confirmDialog({\n      title: `Restore ${partner.name}?`,\n      description: 'They can sign in to Hemera Business again. Taking orders stays off until it is switched on.',\n      confirmLabel: 'Restore',\n    });\n    if (!ok) return;\n    await run(() => actions.restore.mutateAsync(), 'Partner restored');\n  }\n\n  async function payout("
   ],
   [
    "                <StatusPill status={partner.status} />",
    "                <StatusPill status={deleted ? 'deleted' : partner.status} />"
   ],
   [
    "        <div className=\"mt-6 flex gap-1 overflow-x-auto border-b border-neutral-100\">",
    "        {deleted && (\n          <div className=\"mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3\">\n            <p className=\"text-sm text-red-800\">\n              Deleted on {formatDate(partner.deleted_at as string)}. In Hemera Business they see “Account suspended”,\n              and customers can’t order from them.\n            </p>\n            <Button size=\"sm\" onClick={restore} disabled={actions.restore.isPending}>\n              Restore partner\n            </Button>\n          </div>\n        )}\n\n        <div className=\"mt-6 flex gap-1 overflow-x-auto border-b border-neutral-100\">"
   ]
  ]
 },
 {
  "file": "app/api/admin/dashboard/route.ts",
  "marker": "metadata->>kind.neq.subscription",
  "edits": [
   [
    "        .select('id', { count: 'exact', head: true })\n        .gte('created_at', startOfToday.toISOString()),",
    "        .select('id', { count: 'exact', head: true })\n        .gte('created_at', startOfToday.toISOString())\n        .or('metadata->>kind.is.null,metadata->>kind.neq.subscription'),   // plan purchases aren't orders"
   ],
   [
    "        .select('id, order_type, status, total_kobo, metadata, created_at')\n        .order('created_at', { ascending: false })\n        .limit(8),",
    "        .select('id, order_type, status, total_kobo, metadata, created_at')\n        .or('metadata->>kind.is.null,metadata->>kind.neq.subscription')\n        .order('created_at', { ascending: false })\n        .limit(8),"
   ]
  ]
 },
 {
  "file": "lib/orders/admin-steps.ts",
  "marker": "export function canonicalStatus",
  "edits": [
   [
    "import { ORDER_STATUS_LABELS } from '@/lib/orders/status';",
    "import { ORDER_STATUS_LABELS, normalizeOrderStatus } from '@/lib/orders/status';"
   ],
   [
    "  return ADMIN_STEPS[kind].includes(s) ? s : null;\n}",
    "  return ADMIN_STEPS[kind].includes(s) ? s : null;\n}\n\n/**\n * The status shown in admin. The shared helper doesn't know every E-Wash step\n * (e.g. \"at_laundry\") and showed those as Pending; use the real step then.\n */\nexport function canonicalStatus(raw: string, orderType: string) {\n  const base = normalizeOrderStatus(raw as any, orderType as any);\n  const step = normalizeStep(kindOf(orderType), raw);\n  return (step && step !== 'pending' && String(base) === 'pending' ? step : base) as typeof base;\n}"
   ]
  ]
 },
 {
  "file": "app/api/admin/orders/route.ts",
  "marker": "canonicalStatus(",
  "edits": [
   [
    "} from '@/lib/orders/status';\n",
    "} from '@/lib/orders/status';\nimport { canonicalStatus } from '@/lib/orders/admin-steps';\n"
   ],
   [
    "      canonical_status: normalizeOrderStatus(o.status, o.order_type),",
    "      canonical_status: canonicalStatus(o.status, o.order_type),"
   ]
  ]
 },
 {
  "file": "app/api/admin/orders/[id]/route.ts",
  "marker": "canonicalStatus(",
  "edits": [
   [
    "import { normalizeOrderStatus, isSubscriptionOrder } from '@/lib/orders/status';",
    "import { normalizeOrderStatus, isSubscriptionOrder } from '@/lib/orders/status';\nimport { canonicalStatus } from '@/lib/orders/admin-steps';\nimport { contactFor } from '@/lib/admin/order-contacts';"
   ],
   [
    "        canonical_status: normalizeOrderStatus(order.status, order.order_type),",
    "        canonical_status: canonicalStatus(order.status, order.order_type),"
   ],
   [
    "    const metadata = (order.metadata ?? {}) as Record<string, unknown>;",
    "    // Address / email live in order_contacts (private to the customer); add them back for admin.\n    const metadata = {\n      ...((order.metadata ?? {}) as Record<string, unknown>),\n      ...(await contactFor(db, order.id)),\n    } as Record<string, unknown>;"
   ]
  ]
 },
 {
  "file": "app/admin/orders/page.tsx",
  "marker": "stepLabel(status)",
  "edits": [
   [
    "import { useOrdersList } from '@/lib/queries/orders';",
    "import { useOrdersList } from '@/lib/queries/orders';\nimport { stepLabel } from '@/lib/orders/admin-steps';"
   ],
   [
    "${ORDER_STATUS_STYLES[status]}`}",
    "${ORDER_STATUS_STYLES[status] ?? 'bg-blue-50 text-blue-700 ring-blue-200'}`}"
   ],
   [
    "      {ORDER_STATUS_LABELS[status]}\n    </span>",
    "      {stepLabel(status)}\n    </span>"
   ]
  ]
 },
 {
  "file": "app/admin/orders/[id]/page.tsx",
  "marker": "stepLabel(current)",
  "edits": [
   [
    "${ORDER_STATUS_STYLES[current]}`}",
    "${ORDER_STATUS_STYLES[current] ?? 'bg-blue-50 text-blue-700 ring-blue-200'}`}"
   ],
   [
    "                {ORDER_STATUS_LABELS[current]}\n              </span>",
    "                {stepLabel(current)}\n              </span>"
   ],
   [
    "<strong>{ORDER_STATUS_LABELS[current]}</strong>",
    "<strong>{stepLabel(current)}</strong>"
   ]
  ]
 },
 {
  "file": "lib/admin/dispatch.ts",
  "marker": "withContacts(",
  "edits": [
   [
    "// Live dispatch board for the admin:",
    "import { withContacts } from '@/lib/admin/order-contacts';\n\n// Live dispatch board for the admin:"
   ],
   [
    "  const chop = (chopRes.data ?? []) as any[];\n  const wash = ((washRes.data ?? []) as any[]).filter(",
    "  // Customer address / phone live in order_contacts (partners can't read them); add them back here.\n  const chop = await withContacts(db, (chopRes.data ?? []) as any[]);\n  const wash = (await withContacts(db, (washRes.data ?? []) as any[])).filter("
   ]
  ]
 },
 {
  "file": "components/admin/shell.tsx",
  "marker": "/admin/product-reviews",
  "edits": [
   [
    "  Banknote,\n} from 'lucide-react';",
    "  Banknote,\n  ClipboardCheck,\n} from 'lucide-react';"
   ],
   [
    "  { label: 'Products', href: '/admin/products', icon: Package, scope: 'food' },",
    "  { label: 'Products', href: '/admin/products', icon: Package, scope: 'food' },\n  { label: 'Product Review', href: '/admin/product-reviews', icon: ClipboardCheck, scope: 'food' },"
   ]
  ]
 }
];
const NEW_FILES = {
 "lib/admin/order-contacts.ts": "// Customer contact details (address, email, phone) are kept in `order_contacts`, not in\n// orders.metadata, so partners can't read them. Admin pages (server key) merge them back in.\nexport async function withContacts<T extends { id: string; metadata?: any }>(db: any, orders: T[]): Promise<T[]> {\n  const ids = orders.map((o) => o.id).filter(Boolean);\n  for (let i = 0; i < ids.length; i += 200) {\n    const { data, error } = await db\n      .from('order_contacts')\n      .select('order_id, details')\n      .in('order_id', ids.slice(i, i + 200));\n    if (error || !data) return orders; // table not there yet: nothing to merge\n    const byId = new Map((data as any[]).map((r) => [r.order_id, r.details ?? {}]));\n    for (const o of orders) {\n      const d = byId.get(o.id);\n      if (d) o.metadata = { ...(o.metadata ?? {}), ...d };\n    }\n  }\n  return orders;\n}\n\n/** One order's contact details ({} if none). */\nexport async function contactFor(db: any, orderId: string): Promise<Record<string, unknown>> {\n  const { data } = await db.from('order_contacts').select('details').eq('order_id', orderId).maybeSingle();\n  return ((data as any)?.details ?? {}) as Record<string, unknown>;\n}\n",
 "app/api/admin/partners/[id]/restore/route.ts": "import { NextResponse, type NextRequest } from 'next/server';\nimport { adminClient, getRequestAdmin } from '@/lib/auth-server';\nimport { writeAudit } from '@/lib/admin/audit';\nimport { hasScope, scopeFor } from '@/lib/admin/vendors';\n\n// Brings a deleted partner back: they can sign in to Hemera Business again.\n// \"Accepting orders\" stays off until they (or you) switch it on.\nexport async function POST(\n  request: NextRequest,\n  { params }: { params: Promise<{ id: string }> },\n) {\n  try {\n    const admin = await getRequestAdmin();\n    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });\n\n    const { id } = await params;\n    const db = adminClient();\n\n    const { data: v, error } = await db\n      .from('vendors')\n      .select('id, business_name, category, deleted_at')\n      .eq('id', id)\n      .maybeSingle();\n    if (error) return NextResponse.json({ error: error.message }, { status: 500 });\n    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });\n\n    const neededScope = scopeFor((v as any).category);\n    if (!hasScope(admin, neededScope)) {\n      return NextResponse.json({ error: `Missing scope: ${neededScope}` }, { status: 403 });\n    }\n    if (!(v as any).deleted_at) return NextResponse.json({ ok: true, already: true });\n\n    const { error: upErr } = await db\n      .from('vendors')\n      .update({ deleted_at: null, status: 'active' })\n      .eq('id', id);\n    if (upErr) return NextResponse.json({ error: `Could not restore: ${upErr.message}` }, { status: 500 });\n\n    await writeAudit({\n      admin,\n      action: 'partner.restore',\n      targetType: 'vendor',\n      targetId: id,\n      meta: { business_name: (v as any).business_name, category: (v as any).category },\n      request,\n    });\n\n    return NextResponse.json({ ok: true });\n  } catch (err) {\n    if (err instanceof Response) return err;\n    console.error('[partner restore]', err);\n    return NextResponse.json({ error: 'Internal error' }, { status: 500 });\n  }\n}\n",
 "app/api/admin/partners/removed/[userId]/route.ts": "import { NextResponse, type NextRequest } from 'next/server';\nimport { adminClient, getRequestAdmin } from '@/lib/auth-server';\nimport { writeAudit } from '@/lib/admin/audit';\nimport { hasScope } from '@/lib/admin/vendors';\n\n// A partner whose business record was erased by the old Delete button can't be restored\n// (the record is gone). This lets that login register a business again in Hemera Business.\nexport async function DELETE(\n  request: NextRequest,\n  { params }: { params: Promise<{ userId: string }> },\n) {\n  try {\n    const admin = await getRequestAdmin();\n    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });\n    if (!hasScope(admin, 'food') && !hasScope(admin, 'ewash') && !hasScope(admin, 'vendors')) {\n      return NextResponse.json({ error: 'Missing scope' }, { status: 403 });\n    }\n\n    const { userId } = await params;\n    const db = adminClient();\n    const { data: row } = await db\n      .from('hemera_removed_partners')\n      .select('user_id, email, business_name')\n      .eq('user_id', userId)\n      .maybeSingle();\n    if (!row) return NextResponse.json({ error: 'Not found' }, { status: 404 });\n\n    const { error } = await db.from('hemera_removed_partners').delete().eq('user_id', userId);\n    if (error) return NextResponse.json({ error: error.message }, { status: 500 });\n\n    await writeAudit({\n      admin,\n      action: 'partner.allow_register_again',\n      targetType: 'vendor',\n      targetId: userId,\n      meta: { email: (row as any).email, business_name: (row as any).business_name },\n      request,\n    });\n    return NextResponse.json({ ok: true });\n  } catch (err) {\n    if (err instanceof Response) return err;\n    console.error('[removed partner]', err);\n    return NextResponse.json({ error: 'Internal error' }, { status: 500 });\n  }\n}\n",
 "app/api/admin/product-reviews/route.ts": "import { NextResponse, type NextRequest } from 'next/server';\nimport { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';\n\n// Products partners added or changed, waiting for Hemera's review (and the ones already decided).\nexport async function GET(request: NextRequest) {\n  try {\n    const admin = await getRequestAdmin();\n    requireScopeOrThrow(admin, 'food');\n\n    const { searchParams } = new URL(request.url);\n    const raw = searchParams.get('status') ?? 'pending';\n    const status = raw === 'approved' || raw === 'rejected' ? raw : 'pending';\n\n    const db = adminClient();\n    let query = db\n      .from('products')\n      .select('id, store_id, name, description, category, price_kobo, image_url, in_stock, eta_minutes, review_status, review_note, reviewed_at, review_submitted_at, created_at')\n      .eq('review_status', status);\n    query =\n      status === 'pending'\n        ? query.order('review_submitted_at', { ascending: true, nullsFirst: false })\n        : query.order('reviewed_at', { ascending: false, nullsFirst: false });\n    const { data, error } = await query.limit(300);\n    if (error) {\n      const hint = /review_status/.test(error.message)\n        ? 'Run the latest database update (hemera_partner_privacy_reviews.sql) first.'\n        : error.message;\n      return NextResponse.json({ error: hint }, { status: 500 });\n    }\n    const rows = (data ?? []) as any[];\n\n    const storeIds = [...new Set(rows.map((r) => r.store_id).filter(Boolean))];\n    const { data: stores } = storeIds.length\n      ? await db.from('stores').select('id, name, vendor_id, status').in('id', storeIds)\n      : { data: [] as any[] };\n    const storeById = new Map(((stores ?? []) as any[]).map((s) => [s.id, s]));\n\n    const { count: pending } = await db\n      .from('products')\n      .select('id', { count: 'exact', head: true })\n      .eq('review_status', 'pending');\n\n    return NextResponse.json({\n      rows: rows.map((r) => {\n        const s = storeById.get(r.store_id);\n        return {\n          ...r,\n          store_name: s?.name ?? null,\n          store_status: s?.status ?? null,\n          vendor_id: s?.vendor_id ?? null,\n        };\n      }),\n      pending: pending ?? 0,\n    });\n  } catch (err) {\n    if (err instanceof Response) return err;\n    console.error('[product reviews]', err);\n    return NextResponse.json({ error: 'Internal error' }, { status: 500 });\n  }\n}\n",
 "app/api/admin/product-reviews/[id]/route.ts": "import { NextResponse, type NextRequest } from 'next/server';\nimport { adminClient, getRequestAdmin, requireScopeOrThrow } from '@/lib/auth-server';\nimport { writeAudit } from '@/lib/admin/audit';\n\n// Approve or reject a partner's product. The database notifies the partner.\nexport async function PATCH(\n  request: NextRequest,\n  { params }: { params: Promise<{ id: string }> },\n) {\n  try {\n    const admin = await getRequestAdmin();\n    requireScopeOrThrow(admin, 'food');\n\n    const { id } = await params;\n    const body = await request.json().catch(() => ({}));\n    const action = String((body as any)?.action ?? '');\n    const reason = String((body as any)?.reason ?? '').trim().slice(0, 300);\n    if (action !== 'approve' && action !== 'reject') {\n      return NextResponse.json({ error: 'action must be approve or reject' }, { status: 400 });\n    }\n    if (action === 'reject' && !reason) {\n      return NextResponse.json({ error: 'Tell the partner why (they see this reason).' }, { status: 400 });\n    }\n\n    const db = adminClient();\n    const { data: p, error: getErr } = await db\n      .from('products')\n      .select('id, name, store_id, review_status')\n      .eq('id', id)\n      .maybeSingle();\n    if (getErr) return NextResponse.json({ error: getErr.message }, { status: 500 });\n    if (!p) return NextResponse.json({ error: 'Product not found' }, { status: 404 });\n\n    const { error } = await db\n      .from('products')\n      .update(\n        action === 'approve'\n          ? { review_status: 'approved', review_note: null }\n          : { review_status: 'rejected', review_note: reason },\n      )\n      .eq('id', id);\n    if (error) return NextResponse.json({ error: error.message }, { status: 500 });\n\n    await writeAudit({\n      admin,\n      action: action === 'approve' ? 'product.approve' : 'product.reject',\n      targetType: 'product',\n      targetId: id,\n      meta: { name: (p as any).name, store_id: (p as any).store_id, reason: reason || undefined },\n      request,\n    });\n    return NextResponse.json({ ok: true });\n  } catch (err) {\n    if (err instanceof Response) return err;\n    console.error('[product review]', err);\n    return NextResponse.json({ error: 'Internal error' }, { status: 500 });\n  }\n}\n",
 "app/admin/product-reviews/page.tsx": "'use client';\n\n// Products partners added or changed. Customers only see a product after it is approved here.\n// Reject = the partner sees your reason, fixes the product and saves it to send it again.\nimport { useState } from 'react';\nimport Link from 'next/link';\nimport { useQuery, useQueryClient } from '@tanstack/react-query';\nimport { toast } from 'sonner';\nimport { CheckCircle2, RefreshCw, XCircle, ImageOff } from 'lucide-react';\nimport { confirmDialog } from '@/lib/confirm';\n\ntype Row = {\n  id: string;\n  store_id: string;\n  name: string;\n  description: string | null;\n  category: string | null;\n  price_kobo: number;\n  image_url: string | null;\n  in_stock: boolean;\n  eta_minutes: number | null;\n  review_status: 'pending' | 'approved' | 'rejected';\n  review_note: string | null;\n  reviewed_at: string | null;\n  review_submitted_at: string | null;\n  created_at: string | null;\n  store_name: string | null;\n  store_status: string | null;\n  vendor_id: string | null;\n};\ntype Data = { rows: Row[]; pending: number };\n\nconst TABS = [\n  { key: 'pending', label: 'Waiting for review' },\n  { key: 'approved', label: 'Approved' },\n  { key: 'rejected', label: 'Rejected' },\n] as const;\n\nconst naira = (k: number) => `₦${(Number(k ?? 0) / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;\nconst when = (iso: string | null) =>\n  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';\n\nexport default function ProductReviewsPage() {\n  const qc = useQueryClient();\n  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('pending');\n  const [busy, setBusy] = useState<string | null>(null);\n  const [rejecting, setRejecting] = useState<string | null>(null);\n  const [reason, setReason] = useState('');\n\n  const { data, isLoading, error, refetch, isFetching } = useQuery({\n    queryKey: ['product-reviews', tab],\n    queryFn: async () => {\n      const res = await fetch(`/api/admin/product-reviews?status=${tab}`, { credentials: 'same-origin' });\n      const body = await res.json().catch(() => ({}));\n      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);\n      return body as Data;\n    },\n    refetchInterval: 30000,\n  });\n\n  async function decide(r: Row, action: 'approve' | 'reject') {\n    if (action === 'approve') {\n      const ok = await confirmDialog({\n        title: `Approve “${r.name}”?`,\n        description: 'Customers will see it in the restaurant’s menu and can order it. The partner is notified.',\n        confirmLabel: 'Approve',\n      });\n      if (!ok) return;\n    } else if (!reason.trim()) {\n      toast.error('Write a short reason. The partner sees it.');\n      return;\n    }\n    setBusy(r.id);\n    try {\n      const res = await fetch(`/api/admin/product-reviews/${r.id}`, {\n        method: 'PATCH',\n        credentials: 'same-origin',\n        headers: { 'Content-Type': 'application/json' },\n        body: JSON.stringify({ action, reason: action === 'reject' ? reason.trim() : undefined }),\n      });\n      const body = await res.json().catch(() => ({}));\n      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);\n      toast.success(action === 'approve' ? 'Product approved' : 'Product rejected');\n      setRejecting(null);\n      setReason('');\n      await qc.invalidateQueries({ queryKey: ['product-reviews'] });\n    } catch (e) {\n      toast.error(e instanceof Error ? e.message : 'Could not update.');\n    } finally {\n      setBusy(null);\n    }\n  }\n\n  const rows = data?.rows ?? [];\n\n  return (\n    <div className=\"space-y-6\">\n      <div className=\"flex flex-wrap items-end justify-between gap-3\">\n        <div>\n          <h1 className=\"text-2xl font-semibold text-neutral-900\">Product Review</h1>\n          <p className=\"mt-1 text-sm text-neutral-500\">\n            New or changed E-Chop products. Customers only see a product after you approve it.\n          </p>\n        </div>\n        <button\n          type=\"button\"\n          onClick={() => refetch()}\n          className=\"inline-flex items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-700 hover:border-neutral-300\"\n        >\n          <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />\n          Refresh\n        </button>\n      </div>\n\n      <div className=\"flex flex-wrap gap-2\">\n        {TABS.map((x) => (\n          <button\n            key={x.key}\n            type=\"button\"\n            onClick={() => setTab(x.key)}\n            className={`rounded-full px-3.5 py-1.5 text-sm font-medium ${\n              tab === x.key ? 'bg-[#0B1020] text-white' : 'bg-white text-neutral-600 ring-1 ring-neutral-200 hover:ring-neutral-300'\n            }`}\n          >\n            {x.label}\n            {x.key === 'pending' && (data?.pending ?? 0) > 0 ? (\n              <span className=\"ml-2 rounded-full bg-[#E23A2E] px-1.5 py-0.5 text-[10px] font-semibold text-white\">{data?.pending}</span>\n            ) : null}\n          </button>\n        ))}\n      </div>\n\n      {error && <div className=\"rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700\">{(error as Error).message}</div>}\n      {isLoading && <p className=\"text-sm text-neutral-500\">Loading…</p>}\n      {!isLoading && !error && rows.length === 0 && (\n        <div className=\"rounded-xl border border-neutral-200 bg-white px-4 py-12 text-center text-sm text-neutral-500\">\n          {tab === 'pending' ? 'Nothing waiting. New products from partners show up here.' : 'Nothing here yet.'}\n        </div>\n      )}\n\n      <div className=\"grid gap-4 md:grid-cols-2 xl:grid-cols-3\">\n        {rows.map((r) => (\n          <div key={r.id} className=\"flex flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white\">\n            {r.image_url ? (\n              // eslint-disable-next-line @next/next/no-img-element\n              <img src={r.image_url} alt=\"\" className=\"h-44 w-full object-cover\" />\n            ) : (\n              <div className=\"flex h-44 w-full items-center justify-center bg-neutral-50 text-neutral-400\">\n                <ImageOff className=\"h-6 w-6\" />\n              </div>\n            )}\n            <div className=\"flex flex-1 flex-col gap-2 p-4\">\n              <div className=\"flex items-start justify-between gap-3\">\n                <div className=\"min-w-0\">\n                  <p className=\"truncate font-semibold text-neutral-900\">{r.name}</p>\n                  <p className=\"text-xs text-neutral-500\">\n                    {r.vendor_id ? (\n                      <Link href={`/admin/partners/echop/${r.vendor_id}`} className=\"hover:text-[#E23A2E]\">\n                        {r.store_name ?? 'Restaurant'}\n                      </Link>\n                    ) : (\n                      r.store_name ?? 'Restaurant'\n                    )}\n                    {r.category ? ` · ${r.category}` : ''}\n                    {r.eta_minutes ? ` · ${r.eta_minutes} min` : ''}\n                  </p>\n                </div>\n                <p className=\"whitespace-nowrap font-semibold text-neutral-900\">{naira(r.price_kobo)}</p>\n              </div>\n              {r.description ? <p className=\"text-sm text-neutral-600\">{r.description}</p> : (\n                <p className=\"text-sm italic text-neutral-400\">No description</p>\n              )}\n              <p className=\"text-xs text-neutral-400\">\n                {r.review_status === 'pending' ? `Sent ${when(r.review_submitted_at ?? r.created_at)}` : `Reviewed ${when(r.reviewed_at)}`}\n                {r.store_status && r.store_status !== 'approved' ? ` · store ${r.store_status}` : ''}\n              </p>\n              {r.review_status === 'rejected' && r.review_note ? (\n                <p className=\"rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700\">Reason: {r.review_note}</p>\n              ) : null}\n\n              <div className=\"mt-auto pt-2\">\n                {rejecting === r.id ? (\n                  <div className=\"space-y-2\">\n                    <textarea\n                      value={reason}\n                      onChange={(e) => setReason(e.target.value)}\n                      rows={2}\n                      maxLength={300}\n                      placeholder=\"Why? e.g. The photo is blurry, please use a clear photo of the dish.\"\n                      className=\"w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-400\"\n                    />\n                    <div className=\"flex justify-end gap-2\">\n                      <button\n                        type=\"button\"\n                        onClick={() => { setRejecting(null); setReason(''); }}\n                        className=\"rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50\"\n                      >\n                        Cancel\n                      </button>\n                      <button\n                        type=\"button\"\n                        disabled={busy === r.id}\n                        onClick={() => decide(r, 'reject')}\n                        className=\"rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50\"\n                      >\n                        Reject product\n                      </button>\n                    </div>\n                  </div>\n                ) : (\n                  <div className=\"flex flex-wrap justify-end gap-2\">\n                    {r.review_status !== 'approved' && (\n                      <button\n                        type=\"button\"\n                        disabled={busy === r.id}\n                        onClick={() => decide(r, 'approve')}\n                        className=\"inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50\"\n                      >\n                        <CheckCircle2 className=\"h-3.5 w-3.5\" /> Approve\n                      </button>\n                    )}\n                    {r.review_status !== 'rejected' && (\n                      <button\n                        type=\"button\"\n                        disabled={busy === r.id}\n                        onClick={() => { setRejecting(r.id); setReason(''); }}\n                        className=\"inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50\"\n                      >\n                        <XCircle className=\"h-3.5 w-3.5\" /> {r.review_status === 'approved' ? 'Take down' : 'Reject'}\n                      </button>\n                    )}\n                  </div>\n                )}\n              </div>\n            </div>\n          </div>\n        ))}\n      </div>\n    </div>\n  );\n}\n"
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
