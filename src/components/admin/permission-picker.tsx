'use client';

// Roles and exact permissions for one admin.
//  - The main role is always included. More roles can be added.
//  - Only the permissions of the selected roles are shown, grouped per role, per module.
//  - Nothing is ticked automatically: every permission is chosen explicitly.
//  - Removing a role removes the permissions only that role offered.
import { Check, Lock } from 'lucide-react';
import { MODULES, ROLES, cleanPermissions, moduleOf, roleLabel } from '@/lib/admin/permissions';

export type Access = { roles: string[]; scopes: string[] };

export function PermissionPicker({
  mainRole,
  value,
  onChange,
}: {
  mainRole: string;
  value: Access;
  onChange: (next: Access) => void;
}) {
  if (mainRole === 'superadmin') {
    return (
      <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
        Superadmins can do everything, including Settings, Pricing, Audit Log and Admins. No roles or
        permissions need to be chosen.
      </div>
    );
  }

  const roles = [mainRole, ...value.roles.filter((r) => r !== mainRole)].filter((r) => ROLES.some((x) => x.key === r));
  const set = (nextRoles: string[], nextScopes: string[]) =>
    onChange({ roles: nextRoles, scopes: cleanPermissions(nextRoles, nextScopes) });

  const toggleRole = (key: string) => {
    if (key === mainRole) return;
    set(roles.includes(key) ? roles.filter((r) => r !== key) : [...roles, key], value.scopes);
  };
  const togglePerm = (perm: string) =>
    set(roles, value.scopes.includes(perm) ? value.scopes.filter((p) => p !== perm) : [...value.scopes, perm]);

  const permsOfRole = (key: string) =>
    (ROLES.find((r) => r.key === key)?.modules ?? []).flatMap((mk) => (moduleOf(mk)?.actions ?? []).map((a) => `${mk}.${a.action}`));

  const setRoleAll = (key: string, on: boolean) => {
    const ps = permsOfRole(key);
    set(roles, on ? [...new Set([...value.scopes, ...ps])] : value.scopes.filter((p) => !ps.includes(p)));
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">Roles</p>
        <p className="mt-0.5 text-xs text-neutral-500">The main role is always included. Add more roles if this admin covers other areas.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {ROLES.map((r) => {
            const on = roles.includes(r.key);
            const main = r.key === mainRole;
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => toggleRole(r.key)}
                disabled={main}
                title={r.description}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  on ? 'border-[#0B1020] bg-[#0B1020] text-white' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                } ${main ? 'cursor-default' : ''}`}
              >
                {main ? <Lock className="h-3 w-3" /> : on ? <Check className="h-3 w-3" /> : null}
                {r.label}
                {main ? ' (main)' : ''}
              </button>
            );
          })}
        </div>
      </div>

      {roles.map((rk) => {
        const role = ROLES.find((r) => r.key === rk)!;
        const ps = permsOfRole(rk);
        const ticked = ps.filter((p) => value.scopes.includes(p)).length;
        return (
          <div key={rk} className="rounded-xl border border-neutral-200">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 px-4 py-2.5">
              <div>
                <p className="text-sm font-semibold text-neutral-900">{roleLabel(rk)}{rk === mainRole ? ' · main role' : ''}</p>
                <p className="text-xs text-neutral-500">{role.description} · {ticked} of {ps.length} permissions</p>
              </div>
              <div className="flex gap-3 text-xs font-medium">
                <button type="button" onClick={() => setRoleAll(rk, true)} className="text-[#E23A2E] hover:underline">Select all</button>
                <button type="button" onClick={() => setRoleAll(rk, false)} className="text-neutral-500 hover:underline">Clear</button>
              </div>
            </div>
            <div className="divide-y divide-neutral-100">
              {role.modules.map((mk) => {
                const m = MODULES.find((x) => x.key === mk)!;
                return (
                  <div key={mk} className="flex flex-wrap items-start justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-[180px]">
                      <p className="text-sm font-medium text-neutral-900">{m.label}</p>
                      <p className="text-xs text-neutral-500">{m.description}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.actions.map((a) => {
                        const perm = `${mk}.${a.action}`;
                        const on = value.scopes.includes(perm);
                        return (
                          <label
                            key={perm}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                              on ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-neutral-200 text-neutral-600 hover:border-neutral-300'
                            }`}
                          >
                            <input type="checkbox" className="h-3.5 w-3.5" checked={on} onChange={() => togglePerm(perm)} />
                            {a.label}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <p className="text-[11px] text-neutral-400">
        Each permission is separate: E-Chop, E-Wash, E-Plan, customers, partners and finance never give access to each other.
        Everyone sees the Dashboard; only superadmins see Settings, Pricing, Audit Log and Admins.
      </p>
    </div>
  );
}
