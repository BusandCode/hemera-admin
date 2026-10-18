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
  const rows = ((data ?? []) as Record<string, unknown>[]).map(stripSecrets);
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
        stripSecrets({
          user_id: u.id,
          email: u.email ?? null,
          phone: u.phone || null,
          email_confirmed_at: u.email_confirmed_at ?? null,
          created_at: u.created_at,
          last_sign_in_at: u.last_sign_in_at ?? null,
          banned_until: u.banned_until ?? null,
          sign_in_methods: (u.identities ?? []).map((i: any) => i.provider).join(', ') || null,
          ...(u.user_metadata ?? {}),
        }),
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
    { key: 'transactions', title: 'E-Plan transactions', group: 'customer', table: 'transactions', column: 'user_id', value: userId, order: 'created_at', limit: 50 },
    { key: 'eplan', title: 'E-Plan plans', group: 'customer', table: 'eplan_plans', column: 'user_id', value: userId, order: 'created_at' },
    { key: 'wash_plans', title: 'E-Wash subscriptions', group: 'customer', table: 'wash_plans', column: 'user_id', value: userId, order: 'created_at' },
    { key: 'referrals', title: 'People they referred', group: 'customer', table: 'referrals', column: 'referrer_id', value: userId, order: 'created_at' },
    { key: 'notif_settings', title: 'Notification settings', group: 'customer', table: 'notification_settings', column: 'user_id', value: userId },
    { key: 'support', title: 'Support chat', group: 'customer', table: 'support_messages', column: 'user_id', value: userId, order: 'created_at', limit: 30 },
  ];
  sections.push(...((await Promise.all(customer.map((s) => readSection(db, s)))).filter(Boolean) as RecordSection[]));

  // Partner (Hemera Business)
  const { data: vendor } = await db.from('vendors').select('*').eq('user_id', userId).maybeSingle();
  if (vendor) {
    sections.push({ key: 'vendor', title: 'Business', group: 'partner', rows: [stripSecrets(vendor)] });
    const partner: Spec[] = [
      { key: 'stores', title: 'Store (including deleted)', group: 'partner', table: 'stores', column: 'vendor_id', value: vendor.id, order: 'created_at' },
      { key: 'vendor_banks', title: 'Business bank accounts', group: 'partner', table: 'vendor_bank_accounts', column: 'vendor_id', value: vendor.id, order: 'created_at' },
      { key: 'payouts', title: 'Payouts', group: 'partner', table: 'vendor_payouts', column: 'vendor_id', value: vendor.id, order: 'created_at', limit: 50 },
      { key: 'partner_orders', title: 'Orders received', group: 'partner', table: 'orders', column: 'vendor_id', value: vendor.id, order: 'created_at', limit: 50 },
      { key: 'vendor_notif', title: 'Business notification settings', group: 'partner', table: 'vendor_notification_settings', column: 'vendor_id', value: vendor.id },
    ];
    sections.push(...((await Promise.all(partner.map((s) => readSection(db, s)))).filter(Boolean) as RecordSection[]));

    const storeIds = (sections.find((s) => s.key === 'stores')?.rows ?? []).map((r) => r.id as string);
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
        rows: ((products ?? []) as Record<string, unknown>[]).map(stripSecrets),
      });
    }
  }

  // Admin login
  const { data: adminRow } = await db.from('admins').select('*').eq('user_id', userId).maybeSingle();
  if (adminRow) sections.push({ key: 'admin', title: 'Admin access', group: 'admin', rows: [stripSecrets(adminRow)] });

  return sections;
}
