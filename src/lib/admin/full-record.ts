// Everything Hemera stores about one account, gathered for the admin "Full record" view.
// Each section reads whole rows (select *), so new columns show up without code changes.
// Secrets (PINs, password hashes, push tokens, OTPs) are never sent to the browser.

export type RecordSection = {
  key: string;
  title: string;
  group: 'account' | 'customer' | 'partner' | 'admin';
  rows: Record<string, unknown>[];
  note?: string;
};

const SECRET_KEY = /(pin(_|$)|pin_hash|password|secret|token|otp|hash$|salt)/i;
const SAFE_KEYS = new Set(['has_pin', 'pin_login_enabled', 'tx_ref', 'flw_transfer_id']);

export function stripSecrets(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row ?? {})) {
    if (SECRET_KEY.test(k) && !SAFE_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Readable rows: drop internal IDs, empty fields and raw technical data.
// ---------------------------------------------------------------------------

// Internal fields nobody needs to read (links between tables, raw app data).
const HIDDEN_KEYS = new Set([
  'id', 'sub', 'email_verified', 'phone_verified', 'icon', 'sort_order', 'image_path',
  'hours_schedule', 'metadata', 'raw', 'search', 'fts',
]);
const isHidden = (k: string) => HIDDEN_KEYS.has(k) || /_id$/.test(k) || /^raw_/.test(k);

const isEmpty = (v: unknown) =>
  v === null || v === undefined || v === '' ||
  (Array.isArray(v) && v.length === 0) ||
  (typeof v === 'object' && !Array.isArray(v) && v !== null && Object.keys(v as object).length === 0);

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_SHORT: Record<string, string> = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };

function time12(t: string) {
  const h = Number(t.slice(0, 2));
  const m = t.slice(3, 5);
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** {"mon":{"open":true,"from":"08:00","to":"19:00"},...} → "Mon–Fri 8:00 AM – 7:00 PM · Sat–Sun Closed" */
export function summarizeHours(schedule: unknown): string | null {
  if (!schedule || typeof schedule !== 'object') return null;
  const groups: { start: string; end: string; text: string }[] = [];
  for (const d of DAY_ORDER) {
    const day = (schedule as any)[d];
    if (!day) continue;
    const text = day.open && day.from && day.to ? `${time12(day.from)} – ${time12(day.to)}` : 'Closed';
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.end = DAY_SHORT[d];
    else groups.push({ start: DAY_SHORT[d], end: DAY_SHORT[d], text });
  }
  if (!groups.length) return null;
  return groups.map((g) => `${g.start === g.end ? g.start : `${g.start}–${g.end}`} ${g.text}`).join(' · ');
}

/** Pulls the useful parts out of an order's saved details. */
function orderDetails(meta: any): Record<string, unknown> {
  if (!meta || typeof meta !== 'object') return {};
  const lines = Array.isArray(meta.lines) ? meta.lines : [];
  return {
    reference: meta.ref ?? null,
    restaurant: meta.store_name ?? null,
    checkout: meta.checkout_ref ?? null,
    title: meta.title ?? null,
    items: lines.length
      ? lines.map((l: any) => `${l?.qty ?? 1} × ${l?.name ?? 'Item'}`).join(', ')
      : meta.items ?? null,
    delivery_address: meta.address ?? meta.pickup_address ?? null,
    time_slot: meta.slot ?? meta.pickup_time ?? null,
    payment_method: meta.payment_method ?? null,
  };
}

export function readable(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  // Opening hours as one line (only if the short version isn't already saved).
  if (row.hours_schedule && !row.hours) out.opening_hours = summarizeHours(row.hours_schedule);
  if (row.metadata && ('order_type' in row || 'total_kobo' in row)) Object.assign(out, orderDetails(row.metadata));
  for (const [k, v] of Object.entries(row)) {
    if (isHidden(k) || isEmpty(v)) continue;
    out[k === 'hours' ? 'opening_hours' : k] = v;
  }
  for (const k of Object.keys(out)) if (isEmpty(out[k])) delete out[k];
  return out;
}

type Spec = {
  key: string;
  title: string;
  group: RecordSection['group'];
  table: string;
  column: string;
  value: string;
  order?: string;
  limit?: number;
};

async function readSection(db: any, s: Spec): Promise<RecordSection | null> {
  let q = db.from(s.table).select('*').eq(s.column, s.value);
  if (s.order) q = q.order(s.order, { ascending: false });
  if (s.limit) q = q.limit(s.limit);
  const { data, error } = await q;
  if (error) {
    // Table or column not in this project: leave the section out instead of failing the page.
    if (/does not exist|schema cache|Could not find/i.test(error.message)) return null;
    return { key: s.key, title: s.title, group: s.group, rows: [], note: error.message };
  }
  const rows = ((data ?? []) as Record<string, unknown>[]).map((r) => readable(stripSecrets(r)));
  return {
    key: s.key,
    title: s.title,
    group: s.group,
    rows,
    note: s.limit && rows.length >= s.limit ? `Showing the latest ${s.limit}.` : undefined,
  };
}

/** Full record for a login account (customer and/or partner and/or admin). */
export async function getFullRecord(db: any, userId: string): Promise<RecordSection[]> {
  const sections: RecordSection[] = [];

  // Login account
  const { data: authData } = await db.auth.admin.getUserById(userId);
  const u = authData?.user;
  if (u) {
    sections.push({
      key: 'auth',
      title: 'Login account',
      group: 'account',
      rows: [
        readable(stripSecrets({
          user_id: u.id,
          email: u.email ?? null,
          phone: u.phone || null,
          email_confirmed_at: u.email_confirmed_at ?? null,
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at ?? null,
          banned_until: u.banned_until ?? null,
          sign_in_methods: (u.identities ?? []).map((i: any) => i.provider).join(', ') || null,
          ...(u.user_metadata ?? {}),
        })),
      ],
    });
  }

  const customer: Spec[] = [
    { key: 'profile', title: 'Profile', group: 'customer', table: 'profiles', column: 'id', value: userId },
    { key: 'addresses', title: 'Saved addresses', group: 'customer', table: 'addresses', column: 'user_id', value: userId, order: 'created_at' },
    { key: 'wallet', title: 'Wallet', group: 'customer', table: 'wallets', column: 'user_id', value: userId },
    { key: 'bank_accounts', title: 'Bank accounts', group: 'customer', table: 'bank_accounts', column: 'user_id', value: userId, order: 'created_at' },
    { key: 'withdrawals', title: 'Withdrawal requests', group: 'customer', table: 'withdrawal_requests', column: 'user_id', value: userId, order: 'created_at', limit: 50 },
    { key: 'orders', title: 'Orders', group: 'customer', table: 'orders', column: 'user_id', value: userId, order: 'created_at', limit: 50 },
    { key: 'wallet_tx', title: 'Wallet transactions', group: 'customer', table: 'wallet_transactions', column: 'user_id', value: userId, order: 'created_at', limit: 50 },
    { key: 'checkouts', title: 'E-Chop checkouts (payment split by restaurant)', group: 'customer', table: 'checkouts', column: 'user_id', value: userId, order: 'created_at', limit: 50 },
    { key: 'transactions', title: 'E-Plan transactions', group: 'customer', table: 'transactions', column: 'user_id', value: userId, order: 'created_at', limit: 50 },
    { key: 'eplan', title: 'E-Plan plans', group: 'customer', table: 'eplan_plans', column: 'user_id', value: userId, order: 'created_at' },
    { key: 'wash_plans', title: 'E-Wash subscriptions', group: 'customer', table: 'wash_plans', column: 'user_id', value: userId, order: 'created_at' },
    { key: 'referrals', title: 'People they referred', group: 'customer', table: 'referrals', column: 'referrer_id', value: userId, order: 'created_at' },
    { key: 'notif_settings', title: 'Notification settings', group: 'customer', table: 'notification_settings', column: 'user_id', value: userId },
    { key: 'support', title: 'Support chat', group: 'customer', table: 'support_messages', column: 'user_id', value: userId, order: 'created_at', limit: 30 },
  ];
  // Partner (Hemera Business)?
  const { data: vendor } = await db.from('vendors').select('*').eq('user_id', userId).maybeSingle();
  const role = String(u?.user_metadata?.role ?? '').toLowerCase();
  const isPartner = !!vendor || role === 'vendor' || role === 'partner';

  const customerSections = (await Promise.all(customer.map((s) => readSection(db, s)))).filter(Boolean) as RecordSection[];
  if (!isPartner) {
    sections.push(...customerSections);
  } else {
    // Every login gets a basic profile (and sometimes an empty wallet) automatically. For a partner
    // that is not customer activity: show the profile with the account, and customer sections
    // only when there is real customer data in them.
    for (const s of customerSections) {
      if (s.key === 'profile') {
        sections.push({
          ...s,
          title: 'Basic profile (created with the login)',
          group: 'account',
          rows: s.rows.map((r) => {
            const { referral_code: _r, ...rest } = r as Record<string, unknown>;
            return rest;
          }),
        });
        continue;
      }
      if (s.key === 'notif_settings') continue;
      const rows = s.key === 'wallet' ? s.rows.filter((r) => Number((r as any).balance_kobo ?? 0) !== 0) : s.rows;
      if (rows.length) sections.push({ ...s, rows });
    }
  }

  if (vendor) {
    sections.push({ key: 'vendor', title: 'Business', group: 'partner', rows: [readable(stripSecrets(vendor))] });
    const partner: Spec[] = [
      { key: 'stores', title: 'Store (including deleted)', group: 'partner', table: 'stores', column: 'vendor_id', value: vendor.id, order: 'created_at' },
      { key: 'vendor_banks', title: 'Business bank accounts', group: 'partner', table: 'vendor_bank_accounts', column: 'vendor_id', value: vendor.id, order: 'created_at' },
      { key: 'payouts', title: 'Payouts', group: 'partner', table: 'vendor_payouts', column: 'vendor_id', value: vendor.id, order: 'created_at', limit: 50 },
      { key: 'partner_orders', title: 'Orders received', group: 'partner', table: 'orders', column: 'vendor_id', value: vendor.id, order: 'created_at', limit: 50 },
      { key: 'vendor_notif', title: 'Business notification settings', group: 'partner', table: 'vendor_notification_settings', column: 'vendor_id', value: vendor.id },
    ];
    sections.push(...((await Promise.all(partner.map((s) => readSection(db, s)))).filter(Boolean) as RecordSection[]));

    const { data: storeRows } = await db.from('stores').select('id').eq('vendor_id', vendor.id);
    const storeIds = ((storeRows ?? []) as { id: string }[]).map((r) => r.id);
    if (storeIds.length) {
      const { data: products } = await db
        .from('products')
        .select('*')
        .in('store_id', storeIds)
        .order('created_at', { ascending: false });
      sections.push({
        key: 'products',
        title: 'Products',
        group: 'partner',
        rows: ((products ?? []) as Record<string, unknown>[]).map((r) => readable(stripSecrets(r))),
      });
    }
  }

  // Admin login
  const { data: adminRow } = await db.from('admins').select('*').eq('user_id', userId).maybeSingle();
  if (adminRow) sections.push({ key: 'admin', title: 'Admin access', group: 'admin', rows: [readable(stripSecrets(adminRow))] });

  return sections;
}
