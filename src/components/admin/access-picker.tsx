'use client';

// Pick one or more roles for an admin. Each role opens a set of Hemera sections.
// Saved as the admin's `scopes` (the same keys the menu and the server already check).
import { Check } from 'lucide-react';

export const ACCESS_ROLES: { key: string; label: string; sections: string[] }[] = [
  { key: 'admin', label: 'Operations', sections: ['Orders', 'Dispatch', 'Users', 'Suspended Accounts'] },
  { key: 'food', label: 'E-Chop', sections: ['E-Chop partners & stores', 'Products', 'Product Requests', 'Partner Requests (E-Chop)'] },
  { key: 'ewash', label: 'E-Wash', sections: ['E-Wash partners', 'E-Wash Subscribers', 'Partner Requests (E-Wash)'] },
  { key: 'eplan', label: 'E-Plan', sections: ['E-Plan Orders', 'E-Plan meals'] },
  { key: 'finance', label: 'Finance', sections: ['Payments', 'Customer Withdrawals', 'Partner Withdrawals', 'Hemera Earnings', 'Partner payouts'] },
  { key: 'vendors', label: 'Partner approvals', sections: ['Partner Requests (all)'] },
  { key: 'support', label: 'Support', sections: ['Support Chat'] },
  { key: 'notifications', label: 'Notifications', sections: ['Notifications (send to customers)'] },
];

const SUPER_ONLY = ['Settings', 'Pricing', 'Audit Log', 'Admins'];

export function accessLabel(key: string): string {
  return ACCESS_ROLES.find((r) => r.key === key)?.label ?? key;
}

export function AccessPicker({
  value,
  onChange,
  superadmin = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  superadmin?: boolean;
}) {
  if (superadmin) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
        Superadmins can open every part of Hemera, including {SUPER_ONLY.join(', ')}.
      </div>
    );
  }

  const known = new Set(ACCESS_ROLES.map((r) => r.key));
  const extra = value.filter((v) => !known.has(v));   // keep any scope this screen doesn't know
  const toggle = (key: string) =>
    onChange(value.includes(key) ? value.filter((x) => x !== key) : [...value, key]);
  const all = ACCESS_ROLES.every((r) => value.includes(r.key));

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs text-neutral-500">Pick one or more. The admin sees only these sections in the menu.</p>
        <button
          type="button"
          onClick={() => onChange(all ? extra : [...extra, ...ACCESS_ROLES.map((r) => r.key)])}
          className="text-xs font-medium text-[#E23A2E] hover:underline"
        >
          {all ? 'Clear all' : 'Select all'}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {ACCESS_ROLES.map((r) => {
          const on = value.includes(r.key);
          return (
            <button
              key={r.key}
              type="button"
              onClick={() => toggle(r.key)}
              className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                on ? 'border-[#0B1020] bg-[#0B1020]/[0.03]' : 'border-neutral-200 hover:border-neutral-300'
              }`}
            >
              <span
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                  on ? 'border-[#0B1020] bg-[#0B1020] text-white' : 'border-neutral-300 bg-white'
                }`}
              >
                {on && <Check className="h-3 w-3" />}
              </span>
              <span>
                <span className="block text-sm font-medium text-neutral-900">{r.label}</span>
                <span className="block text-xs text-neutral-500">{r.sections.join(' · ')}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-neutral-400">
        Everyone sees the Dashboard. Only superadmins see {SUPER_ONLY.join(', ')}.
      </p>
    </div>
  );
}
