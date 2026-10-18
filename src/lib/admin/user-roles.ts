// What each account is on Hemera: customer, partner (E-Chop / E-Wash) and/or admin.
// One login can have more than one role, e.g. a partner who also orders food.
//
//   partner  = has a row in `vendors`
//   admin    = has an active row in `admins`
//   customer = neither of those, OR has used the customer app (saved an address or placed an order)

export type RoleKey = 'customer' | 'partner' | 'admin';
export type UserRole = { key: RoleKey; label: string; detail?: string };

type VendorRow = { user_id: string; category: string | null; status: string | null };
type AdminRow = { user_id: string | null; status: string | null; role: string | null };

const PARTNER_STATUS: Record<string, string> = {
  pending: 'awaiting approval',
  active: 'approved',
  suspended: 'suspended',
  rejected: 'rejected',
};

/** Roles for the given accounts. `db` is the service-role client. */
export async function getUserRoles(db: any, userIds: string[]): Promise<Map<string, UserRole[]>> {
  const out = new Map<string, UserRole[]>();
  if (userIds.length === 0) return out;

  const ids = [...new Set(userIds)];
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 300) chunks.push(ids.slice(i, i + 300));

  const vendors: VendorRow[] = [];
  const admins: AdminRow[] = [];
  for (const chunk of chunks) {
    const [v, a] = await Promise.all([
      db.from('vendors').select('user_id, category, status').in('user_id', chunk),
      db.from('admins').select('user_id, status, role').in('user_id', chunk),
    ]);
    vendors.push(...((v.data ?? []) as VendorRow[]));
    admins.push(...((a.data ?? []) as AdminRow[]));
  }

  const vendorBy = new Map(vendors.map((v) => [v.user_id, v]));
  const adminBy = new Map(
    admins.filter((a) => a.user_id && a.status === 'active').map((a) => [a.user_id as string, a]),
  );

  // Partners and admins only count as customers if they have used the customer app.
  const needsCheck = ids.filter((id) => vendorBy.has(id) || adminBy.has(id));
  const usedCustomerApp = new Set<string>();
  for (let i = 0; i < needsCheck.length; i += 300) {
    const chunk = needsCheck.slice(i, i + 300);
    const [addr, ord] = await Promise.all([
      db.from('addresses').select('user_id').in('user_id', chunk),
      db.from('orders').select('user_id').in('user_id', chunk),
    ]);
    for (const r of (addr.data ?? []) as any[]) usedCustomerApp.add(r.user_id);
    for (const r of (ord.data ?? []) as any[]) usedCustomerApp.add(r.user_id);
  }

  for (const id of ids) {
    const roles: UserRole[] = [];
    const v = vendorBy.get(id);
    const a = adminBy.get(id);
    if (!v && !a) roles.push({ key: 'customer', label: 'Customer' });
    else if (usedCustomerApp.has(id)) roles.push({ key: 'customer', label: 'Customer' });
    if (v) {
      const kind = String(v.category ?? '').toLowerCase().includes('wash') ? 'E-Wash' : 'E-Chop';
      roles.push({
        key: 'partner',
        label: `${kind} partner`,
        detail: PARTNER_STATUS[String(v.status ?? '')] ?? v.status ?? undefined,
      });
    }
    if (a) roles.push({ key: 'admin', label: a.role === 'superadmin' ? 'Super admin' : 'Admin' });
    out.set(id, roles);
  }
  return out;
}
