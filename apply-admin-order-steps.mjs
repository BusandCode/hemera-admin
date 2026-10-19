import { mkdirSync, writeFileSync, existsSync, readFileSync, copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Hemera admin: fix "Invalid status for echop" on the order page.
//  - The order page now shows only the steps that fit the order (E-Chop or E-Wash).
//  - The status API accepts the other names the apps use (accepted, handed over, processing…)
//    and gives a clear message if a step doesn't fit.
//  - The "Raw status" field on the order page is removed.
// Run from the ROOT of hemera-admin:  node apply-admin-order-steps.mjs
const CHECK = () => existsSync(join('src', 'app')) || existsSync('app');
const ROOT_DIR = () => (existsSync(join('src', 'app')) ? 'src' : '.');
const WRONG_FOLDER = 'Run this from the root of hemera-admin (the folder with package.json).';
const PATCHES = [
 {
  "file": "app/admin/orders/[id]/page.tsx",
  "marker": "stepsFor(order.order_type)",
  "edits": [
   [
    "import { CheckoutSplit } from '@/components/admin/checkout-split';\n",
    "import { CheckoutSplit } from '@/components/admin/checkout-split';\nimport { stepsFor, stepLabel } from '@/lib/orders/admin-steps';\n"
   ],
   [
    "  CANONICAL_ORDER_STATUSES,\n",
    ""
   ],
   [
    "  async function handleChange(next: CanonicalOrderStatus) {",
    "  async function handleChange(next: string) {"
   ],
   [
    "      title: `Change status to ${ORDER_STATUS_LABELS[next]}?`,\n      description: `\"${order.ref ?? order.id.slice(0, 8)}\" will be marked as ${ORDER_STATUS_LABELS[next].toLowerCase()}.`,",
    "      title: `Change status to ${stepLabel(next)}?`,\n      description: `\"${order.ref ?? order.id.slice(0, 8)}\" will be marked as ${stepLabel(next).toLowerCase()}.`,"
   ],
   [
    "      await updateStatus.mutateAsync(next);\n      toast.success(`Order marked as ${ORDER_STATUS_LABELS[next]}`);",
    "      await updateStatus.mutateAsync(next as CanonicalOrderStatus);\n      toast.success(`Order marked as ${stepLabel(next)}`);"
   ],
   [
    "          <Field label=\"Raw status\">\n            <span className=\"font-mono text-xs\">{order.status}</span>\n          </Field>\n",
    ""
   ],
   [
    "          {CANONICAL_ORDER_STATUSES.map((s) => {",
    "          {stepsFor(order.order_type).map((s) => {"
   ],
   [
    "                {ORDER_STATUS_LABELS[s]}\n",
    "                {stepLabel(s)}\n"
   ]
  ]
 }
];
const NEW_FILES = {
 "lib/orders/admin-steps.ts": "// The status steps admin can set, per order type, and how they are named.\n// E-Chop and E-Wash have different steps, so the order page only shows the ones that fit the order.\nimport { ORDER_STATUS_LABELS } from '@/lib/orders/status';\n\nexport type OrderKind = 'echop' | 'ewash';\n\nexport const ADMIN_STEPS: Record<OrderKind, string[]> = {\n  echop: ['pending', 'approved', 'preparing', 'ready', 'picked_up', 'out_for_delivery', 'delivered', 'cancelled'],\n  ewash: ['pending', 'approved', 'picked_up', 'at_laundry', 'processing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'],\n};\n\nconst FALLBACK_LABELS: Record<string, string> = {\n  pending: 'Pending',\n  approved: 'Accepted',\n  preparing: 'Preparing',\n  processing: 'Processing',\n  at_laundry: 'At laundry',\n  ready: 'Ready',\n  picked_up: 'Picked up',\n  out_for_delivery: 'Out for delivery',\n  delivered: 'Delivered',\n  cancelled: 'Cancelled',\n};\n\n// Other names the apps use for the same step.\nconst ALIASES: Record<string, string> = {\n  placed: 'pending', received: 'pending', scheduled: 'pending', new: 'pending',\n  accepted: 'approved', confirmed: 'approved',\n  handed_over: 'picked_up', pickup_received: 'picked_up',\n  ready_for_dispatch: 'ready',\n  completed: 'delivered',\n  canceled: 'cancelled', rejected: 'cancelled',\n};\n\nexport function kindOf(orderType: string | null | undefined): OrderKind {\n  return orderType === 'ewash' ? 'ewash' : 'echop';\n}\n\nexport function stepsFor(orderType: string | null | undefined): string[] {\n  return ADMIN_STEPS[kindOf(orderType)];\n}\n\nexport function stepLabel(step: string): string {\n  return (ORDER_STATUS_LABELS as Record<string, string | undefined>)[step] ?? FALLBACK_LABELS[step] ?? step;\n}\n\n/** Turns what was sent (\"Picked-up\", \"accepted\", \"processing\" for food…) into a step for this order type, or null. */\nexport function normalizeStep(kind: OrderKind, input: unknown): string | null {\n  let s = String(input ?? '').trim().toLowerCase().replace(/[\\s-]+/g, '_');\n  s = ALIASES[s] ?? s;\n  if (kind === 'echop' && s === 'processing') s = 'preparing';\n  if (kind === 'ewash' && s === 'preparing') s = 'processing';\n  return ADMIN_STEPS[kind].includes(s) ? s : null;\n}\n",
 "app/api/admin/orders/[id]/status/route.ts": "import { NextResponse, type NextRequest } from 'next/server';\nimport { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';\nimport { writeAudit } from '@/lib/admin/audit';\nimport { ADMIN_STEPS, kindOf, normalizeStep, stepLabel } from '@/lib/orders/admin-steps';\n\n/**\n * Canonical admin status → raw value the mobile app understands, per type.\n */\nconst RAW_BY_TYPE: Record<'echop' | 'ewash', Record<string, string>> = {\n  echop: {\n    pending: 'received',\n    approved: 'confirmed',\n    preparing: 'preparing',\n    ready: 'ready',\n    picked_up: 'picked-up',\n    out_for_delivery: 'out-for-delivery',\n    delivered: 'delivered',\n    cancelled: 'cancelled',\n  },\n  ewash: {\n    pending: 'scheduled',\n    approved: 'confirmed',\n    picked_up: 'picked-up',\n    at_laundry: 'at_laundry',\n    processing: 'processing',\n    ready: 'ready',\n    out_for_delivery: 'out-for-delivery',\n    delivered: 'delivered',\n    cancelled: 'cancelled',\n  },\n};\n\nexport async function PATCH(\n  request: NextRequest,\n  { params }: { params: Promise<{ id: string }> },\n) {\n  try {\n    const admin = await getRequestAdmin();\n    requireAdminOrThrow(admin);\n\n    const { id } = await params;\n    const body = await request.json();\n    const requested = String(body?.status ?? '');\n\n    const db = adminClient();\n\n    const { data: current, error: fetchError } = await db\n      .from('orders')\n      .select('id, order_type, status, metadata')\n      .eq('id', id)\n      .maybeSingle();\n\n    if (fetchError) {\n      return NextResponse.json({ error: fetchError.message }, { status: 500 });\n    }\n    if (!current) {\n      return NextResponse.json({ error: 'Order not found' }, { status: 404 });\n    }\n\n    const type = kindOf(current.order_type);\n    const next = normalizeStep(type, requested);\n    if (!next) {\n      const name = type === 'ewash' ? 'E-Wash' : 'E-Chop';\n      return NextResponse.json(\n        {\n          error: `\"${requested || 'empty'}\" is not a step for ${name} orders. Choose one of: ${ADMIN_STEPS[type].map(stepLabel).join(', ')}.`,\n        },\n        { status: 400 },\n      );\n    }\n\n    const rawStatus = RAW_BY_TYPE[type][next];\n    if (!rawStatus) {\n      return NextResponse.json(\n        { error: `${stepLabel(next)} can't be set on this order.` },\n        { status: 400 },\n      );\n    }\n\n    const { error: updateError } = await db\n      .from('orders')\n      .update({\n        status: rawStatus,\n        status_updated_at: new Date().toISOString(),\n      })\n      .eq('id', id);\n\n    if (updateError) {\n      return NextResponse.json({ error: updateError.message }, { status: 500 });\n    }\n\n    await writeAudit({\n      admin: admin!,\n      action: 'order.status_change',\n      targetType: 'order',\n      targetId: id,\n      meta: {\n        order_type: type,\n        from: current.status,\n        to: rawStatus,\n        canonical: next,\n      },\n      request,\n    });\n\n    return NextResponse.json({\n      ok: true,\n      status: rawStatus,\n      order_type: type,\n      canonical: next,\n    });\n  } catch (err) {\n    if (err instanceof Response) return err;\n    console.error('[order status update]', err);\n    return NextResponse.json({ error: 'Internal error' }, { status: 500 });\n  }\n}\n"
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
