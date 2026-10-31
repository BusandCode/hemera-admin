// One status for a Hemera account, shown in the main Status column of Users:
//   active   = can use Hemera
//   inactive = suspended (customer account suspended, login blocked, or partner suspended)
//   deleted  = deleted by the user or by an admin. Access is removed; all history is kept.
export type AccountStatus = 'active' | 'inactive' | 'deleted';

export const ACCOUNT_STATUS_LABEL: Record<AccountStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  deleted: 'Deleted',
};

type P = { account_status?: string | null } | null | undefined;
type V = { status?: string | null; deleted_at?: string | null } | null | undefined;
type U = { banned_until?: string | null } | null | undefined;

export function accountStatus(profile: P, vendor: V, authUser: U, isCustomer = true): AccountStatus {
  const ps = String(profile?.account_status ?? 'active');
  if (ps === 'deleted') return 'deleted';
  // A partner-only login whose partner record was deleted.
  if (vendor?.deleted_at && !isCustomer) return 'deleted';
  const banned = !!authUser?.banned_until && new Date(authUser.banned_until).getTime() > Date.now();
  if (banned || ps === 'suspended' || vendor?.status === 'suspended') return 'inactive';
  return 'active';
}
