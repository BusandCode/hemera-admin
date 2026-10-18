'use client';

// Role badges for a Hemera account: Customer, E-Chop / E-Wash partner, Admin.
export type RoleBadge = { key: 'customer' | 'partner' | 'admin'; label: string; detail?: string };

const STYLE: Record<RoleBadge['key'], string> = {
  customer: 'bg-blue-50 text-blue-700 ring-blue-200',
  partner: 'bg-orange-50 text-orange-700 ring-orange-200',
  admin: 'bg-neutral-900 text-white ring-neutral-900',
};

export function RoleBadges({ roles }: { roles: RoleBadge[] | undefined }) {
  if (!roles || roles.length === 0) return <span className="text-xs text-neutral-400">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((r) => (
        <span
          key={r.key}
          title={r.detail ? `${r.label} · ${r.detail}` : r.label}
          className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${STYLE[r.key]}`}
        >
          {r.label}
          {r.key === 'partner' && r.detail && r.detail !== 'approved' ? (
            <span className="ml-1 opacity-70">({r.detail})</span>
          ) : null}
        </span>
      ))}
    </div>
  );
}
