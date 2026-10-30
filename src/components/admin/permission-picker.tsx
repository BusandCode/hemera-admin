'use client';

// What an admin can do. Simple:
//  1. Superadmin = everything. Otherwise
//  2. pick one or more roles, then
//  3. tick the sections of each role this admin should have (all are ticked when a role is added).
// Each section is separate: ticking one never gives another.
import { Check, ShieldCheck } from 'lucide-react';
import { MODULES, ROLES, cleanPermissions, moduleOf } from '@/lib/admin/permissions';

export type Access = { superadmin: boolean; roles: string[]; scopes: string[] };

const permsOf = (moduleKey: string) => (moduleOf(moduleKey)?.actions ?? []).map((a) => `${moduleKey}.${a.action}`);
const roleModules = (roleKey: string) => ROLES.find((r) => r.key === roleKey)?.modules ?? [];

export function PermissionPicker({ value, onChange }: { value: Access; onChange: (next: Access) => void }) {
  const roles = value.roles.filter((r) => ROLES.some((x) => x.key === r));
  const has = (mk: string) => permsOf(mk).some((p) => value.scopes.includes(p));

  const emit = (nextRoles: string[], nextScopes: string[]) =>
    onChange({ superadmin: false, roles: nextRoles, scopes: cleanPermissions(nextRoles, nextScopes) });

  const toggleRole = (key: string) => {
    if (roles.includes(key)) {
      emit(roles.filter((r) => r !== key), value.scopes);
    } else {
      // A new role starts with all its sections ticked; untick what this admin shouldn't have.
      emit([...roles, key], [...value.scopes, ...roleModules(key).flatMap(permsOf)]);
    }
  };

  const toggleSection = (mk: string) => {
    const ps = permsOf(mk);
    emit(roles, has(mk) ? value.scopes.filter((p) => !ps.includes(p)) : [...value.scopes, ...ps]);
  };

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-neutral-200 px-4 py-3">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4"
          checked={value.superadmin}
          onChange={(e) => onChange({ superadmin: e.target.checked, roles: e.target.checked ? [] : roles, scopes: e.target.checked ? [] : value.scopes })}
        />
        <span>
          <span className="flex items-center gap-1.5 text-sm font-medium text-neutral-900">
            <ShieldCheck className="h-4 w-4 text-[#E23A2E]" /> Superadmin
          </span>
          <span className="block text-xs text-neutral-500">Full access to everything, including Settings, Pricing, Audit Log and Admins.</span>
        </span>
      </label>

      {!value.superadmin && (
        <>
          <div>
            <p className="text-sm font-medium text-neutral-900">Roles</p>
            <p className="text-xs text-neutral-500">Pick one or more.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ROLES.map((r) => {
                const on = roles.includes(r.key);
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => toggleRole(r.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium ${
                      on ? 'border-[#0B1020] bg-[#0B1020] text-white' : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-300'
                    }`}
                  >
                    {on && <Check className="h-3 w-3" />}
                    {r.label}
                  </button>
                );
              })}
            </div>
          </div>

          {roles.map((rk) => {
            const role = ROLES.find((r) => r.key === rk)!;
            return (
              <div key={rk} className="rounded-xl border border-neutral-200 p-4">
                <p className="text-sm font-semibold text-neutral-900">{role.label}</p>
                <p className="text-xs text-neutral-500">What this admin can manage:</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {role.modules.map((mk) => {
                    const m = MODULES.find((x) => x.key === mk)!;
                    return (
                      <label key={mk} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-neutral-200 px-3 py-2 hover:border-neutral-300">
                        <input type="checkbox" className="mt-0.5 h-4 w-4" checked={has(mk)} onChange={() => toggleSection(mk)} />
                        <span>
                          <span className="block text-sm text-neutral-900">{m.label}</span>
                          <span className="block text-xs text-neutral-500">{m.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
