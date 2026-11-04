// Hemera admin permissions — one list used by the menu, the Admins screens and every API route.
//
// A permission is "<module>.<action>", e.g. "echop.orders.view". Nothing is implied by anything
// else: having "echop.orders.view" does not give "ewash.orders.view", and having Users access does
// not give partners. Superadmins have everything.
//
// A role (food_admin, laundry_admin, …) only decides WHICH permissions can be picked for an admin.
// An admin can have several roles; they get exactly the permissions that were ticked, and only
// permissions offered by one of their roles are kept when saving.

export type Action = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'manage' | 'reply' | 'send';

export type Module = {
  key: string;                 // e.g. "echop.orders"
  label: string;               // shown on the Admins screen
  description: string;
  actions: { action: Action; label: string }[];
};

const A = (action: Action, label: string) => ({ action, label });

export const MODULES: Module[] = [
  // ---------------------------------------------------------------- E-Chop (food)
  { key: 'echop.partners', label: 'Restaurants (E-Chop partners)', description: 'E-Chop partner list, details, partner requests',
    actions: [A('view', 'View'), A('approve', 'Approve / reject sign-ups'), A('edit', 'Suspend / pause orders'), A('delete', 'Delete / restore')] },
  { key: 'echop.stores', label: 'Restaurant stores', description: 'Store review (new and changed stores)',
    actions: [A('view', 'View'), A('approve', 'Approve / reject / suspend')] },
  { key: 'echop.orders', label: 'E-Chop orders', description: 'Food orders and checkouts',
    actions: [A('view', 'View'), A('manage', 'Change status')] },
  { key: 'echop.dispatch', label: 'E-Chop dispatch', description: 'Food deliveries on the Dispatch board',
    actions: [A('view', 'View'), A('manage', 'Handle alerts')] },
  { key: 'echop.products', label: 'Food', description: 'Approved menu items of every restaurant',
    actions: [A('view', 'View'), A('create', 'Add'), A('edit', 'Edit'), A('delete', 'Delete')] },
  { key: 'echop.product_requests', label: 'Food requests', description: 'New / changed food from partners waiting for review',
    actions: [A('view', 'View'), A('approve', 'Approve / reject')] },
  { key: 'echop.promotions', label: 'Food promotions', description: 'Promo codes',
    actions: [A('view', 'View'), A('manage', 'Create / edit / delete')] },

  // ---------------------------------------------------------------- E-Wash (laundry)
  { key: 'ewash.partners', label: 'Laundry partners', description: 'E-Wash partner list, details, partner requests',
    actions: [A('view', 'View'), A('approve', 'Approve / reject sign-ups'), A('edit', 'Suspend / pause orders'), A('delete', 'Delete / restore')] },
  { key: 'ewash.orders', label: 'E-Wash orders', description: 'Laundry pickups',
    actions: [A('view', 'View'), A('manage', 'Change status')] },
  { key: 'ewash.dispatch', label: 'E-Wash dispatch', description: 'Laundry pickups and deliveries on the Dispatch board',
    actions: [A('view', 'View'), A('manage', 'Handle alerts')] },
  { key: 'ewash.subscriptions', label: 'E-Wash subscriptions', description: 'Laundry plan subscribers',
    actions: [A('view', 'View'), A('manage', 'Manage')] },

  // ---------------------------------------------------------------- E-Plan
  { key: 'eplan.plans', label: 'E-Plan orders', description: 'E-Plan subscriptions (plans) of users',
    actions: [A('view', 'View'), A('manage', 'Cancel plans')] },
  { key: 'eplan.meals', label: 'E-Plan meals', description: 'Meals: add, dispatch, delivered / missed',
    actions: [A('view', 'View'), A('create', 'Add meals'), A('edit', 'Update / dispatch / resolve')] },
  { key: 'eplan.payments', label: 'E-Plan payments', description: 'E-Plan wallet / payments page',
    actions: [A('view', 'View')] },

  // ---------------------------------------------------------------- Finance
  { key: 'finance.payments', label: 'Payments', description: 'Wallet top-ups and payments',
    actions: [A('view', 'View')] },
  { key: 'finance.customer_withdrawals', label: 'Customer withdrawals', description: 'Customers withdrawing from their wallet',
    actions: [A('view', 'View'), A('approve', 'Approve / reject')] },
  { key: 'finance.partner_withdrawals', label: 'Partner withdrawals', description: 'Partner payout requests',
    actions: [A('view', 'View'), A('approve', 'Mark paid / reject')] },
  { key: 'finance.earnings', label: 'Hemera earnings', description: 'Commissions, fees and the Hemera account',
    actions: [A('view', 'View')] },

  // ---------------------------------------------------------------- Support
  { key: 'support.customers', label: 'Customer management', description: 'Customer accounts (not partners or admins)',
    actions: [A('view', 'View'), A('edit', 'Suspend / restore')] },
  { key: 'echop.videos', label: 'Thrud videos', description: 'Meal videos from restaurants (approve before customers see them)',
    actions: [A('view', 'View'), A('approve', 'Approve / reject'), A('delete', 'Delete')] },
  { key: 'support.chat', label: 'Support chat', description: 'Live Chat with customers and partners',
    actions: [A('view', 'View'), A('reply', 'Reply')] },
  { key: 'support.notifications', label: 'Notifications', description: 'Send notifications to customers',
    actions: [A('view', 'View'), A('send', 'Create / send')] },

  // ---------------------------------------------------------------- Our Products (Hemera's own shop)
  { key: 'shop.products', label: 'Our Products', description: 'Products Hemera sells in the customer app',
    actions: [A('view', 'View'), A('create', 'Add'), A('edit', 'Edit / hide'), A('delete', 'Delete')] },
  { key: 'shop.orders', label: 'Our Products orders', description: 'Orders from Our Products (separate from other orders)',
    actions: [A('view', 'View'), A('manage', 'Change status / cancel & refund')] },
];

export type RoleKey = 'food_admin' | 'laundry_admin' | 'eplan_admin' | 'finance_admin' | 'support_admin' | 'vendor_manager' | 'store_admin';

/** Which modules each role offers. */
export const ROLES: { key: RoleKey; label: string; description: string; modules: string[] }[] = [
  { key: 'food_admin', label: 'Food Domain Admin', description: 'E-Chop restaurants, orders, products',
    modules: ['echop.partners', 'echop.stores', 'echop.orders', 'echop.dispatch', 'echop.products', 'echop.product_requests', 'echop.videos', 'echop.promotions'] },
  { key: 'laundry_admin', label: 'Laundry Domain Admin', description: 'E-Wash laundries, pickups, subscriptions',
    modules: ['ewash.partners', 'ewash.orders', 'ewash.dispatch', 'ewash.subscriptions'] },
  { key: 'eplan_admin', label: 'E-Plan Domain Admin', description: 'E-Plan plans and meals',
    modules: ['eplan.plans', 'eplan.meals', 'eplan.payments'] },
  { key: 'finance_admin', label: 'Finance Admin', description: 'Payments, withdrawals, earnings',
    modules: ['finance.payments', 'finance.customer_withdrawals', 'finance.partner_withdrawals', 'finance.earnings'] },
  { key: 'support_admin', label: 'Support Admin', description: 'Customers, Live Chat, notifications',
    modules: ['support.customers', 'support.chat', 'support.notifications'] },
  { key: 'vendor_manager', label: 'Vendor Manager', description: 'Partner sign-ups and stores (E-Chop and E-Wash)',
    modules: ['echop.partners', 'echop.stores', 'ewash.partners'] },
  { key: 'store_admin', label: 'Our Products Admin', description: 'Hemera’s own products and their orders',
    modules: ['shop.products', 'shop.orders'] },
];

export const ALL_PERMISSIONS: string[] = MODULES.flatMap((m) => m.actions.map((a) => `${m.key}.${a.action}`));

export function moduleOf(key: string): Module | undefined {
  return MODULES.find((m) => m.key === key);
}

export function roleLabel(key: string): string {
  if (key === 'superadmin') return 'Superadmin';
  return ROLES.find((r) => r.key === key)?.label ?? key;
}

/** Permissions a set of roles can offer. */
export function permissionsForRoles(roles: string[]): Set<string> {
  const out = new Set<string>();
  for (const r of ROLES) {
    if (!roles.includes(r.key)) continue;
    for (const mk of r.modules) {
      const m = moduleOf(mk);
      if (m) for (const a of m.actions) out.add(`${m.key}.${a.action}`);
    }
  }
  return out;
}

/** Keep only real permissions offered by the admin's roles (removing a role removes its permissions). */
export function cleanPermissions(roles: string[], permissions: string[]): string[] {
  const allowed = permissionsForRoles(roles);
  return [...new Set(permissions)].filter((p) => allowed.has(p)).sort();
}

type AdminLike = { role?: string | null; scopes?: string[] | null } | null | undefined;

export function isSuperadmin(admin: AdminLike): boolean {
  return admin?.role === 'superadmin';
}

/** Has this exact permission (or any of the listed ones). */
export function can(admin: AdminLike, perm: string | string[]): boolean {
  if (!admin) return false;
  if (isSuperadmin(admin)) return true;
  const have = admin.scopes ?? [];
  return (Array.isArray(perm) ? perm : [perm]).some((p) => have.includes(p));
}

/** E-Chop / E-Wash module for a partner or order category ("echop", "ewash", "laundry"…). */
export function domainOf(category: string | null | undefined): 'echop' | 'ewash' {
  return String(category ?? '').toLowerCase().includes('wash') ? 'ewash' : 'echop';
}

/**
 * What gets saved for an admin. Superadmin: no roles/permissions needed.
 * Otherwise: valid roles only (main role first), and only permissions those roles offer.
 */
export function normalizeAdminAccess(input: { role?: unknown; roles?: unknown; scopes?: unknown }):
  { ok: true; role: string; roles: string[]; scopes: string[] } | { ok: false; error: string } {
  const role = String(input.role ?? '');
  if (role === 'superadmin') return { ok: true, role, roles: [], scopes: [] };
  const valid = new Set(ROLES.map((r) => r.key as string));
  const asked = Array.isArray(input.roles) ? input.roles.map(String) : [];
  const roles = [...new Set(asked.length ? asked : [role])].filter((r) => valid.has(r));
  if (roles.length === 0) return { ok: false, error: 'Choose at least one role.' };
  const scopes = cleanPermissions(roles, Array.isArray(input.scopes) ? input.scopes.map(String) : []);
  if (scopes.length === 0) return { ok: false, error: 'Tick at least one section.' };
  return { ok: true, role: roles[0], roles, scopes };
}
