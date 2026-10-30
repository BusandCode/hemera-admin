import { can, domainOf, isSuperadmin } from '@/lib/admin/permissions';

/** May this admin open this account? Customers, E-Chop partners, E-Wash partners and admins are separate. */
export async function canSeeAccount(db: any, admin: any, userId: string): Promise<boolean> {
  if (isSuperadmin(admin)) return true;
  const [{ data: v }, { data: a }] = await Promise.all([
    db.from('vendors').select('category').eq('user_id', userId).maybeSingle(),
    db.from('admins').select('id').eq('user_id', userId).maybeSingle(),
  ]);
  if (a) return false;                                              // admin logins: superadmin only
  if (v) return can(admin, `${domainOf((v as any).category)}.partners.view`);
  return can(admin, 'support.customers.view');
}

export const ANY_ACCOUNT_VIEW = ['support.customers.view', 'echop.partners.view', 'ewash.partners.view'];
