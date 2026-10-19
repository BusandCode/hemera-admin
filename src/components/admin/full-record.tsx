'use client';

// "Full record": every detail Hemera stores about an account, grouped into sections.
// Values are formatted for reading: dates, ₦ amounts (columns ending in _kobo), yes/no, images.
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { RAW_FIELD, ReadableDetails } from '@/components/admin/readable-details';

type Section = {
  key: string;
  title: string;
  group: 'account' | 'customer' | 'partner' | 'admin';
  rows: Record<string, unknown>[];
  note?: string;
};

const GROUP_LABEL: Record<Section['group'], string> = {
  account: 'Account',
  customer: 'Customer app',
  partner: 'Hemera Business (partner)',
  admin: 'Admin',
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const IMAGE_URL = /^https?:\/\/\S+\.(png|jpe?g|webp|gif|heic)(\?\S*)?$/i;

function label(key: string) {
  const text = key.replace(/_kobo$/, '').replace(/_/g, ' ').replace(/\bid\b/i, 'ID').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Value({ k, v }: { k: string; v: unknown }) {
  if (v === null || v === undefined || v === '') return <span className="text-neutral-400">—</span>;
  if (typeof v === 'boolean') return <span>{v ? 'Yes' : 'No'}</span>;
  if (typeof v === 'number' && /_kobo$/.test(k)) {
    return <span>₦{(v / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}</span>;
  }
  if (typeof v === 'string' && ISO_DATE.test(v)) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) {
      return <span>{d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>;
    }
  }
  if (typeof v === 'string' && IMAGE_URL.test(v)) {
    return (
      <a href={v} target="_blank" rel="noreferrer">
        <img src={v} alt="" className="h-12 w-12 rounded-md object-cover ring-1 ring-neutral-200" />
      </a>
    );
  }
  if (Array.isArray(v) && v.every((x) => typeof x !== 'object')) return <span>{v.join(', ') || '—'}</span>;
  if (typeof v === 'object') {
    return (
      <ReadableDetails value={v} className="max-w-md space-y-0.5 text-[11px]" />
    );
  }
  return <span className="break-words">{String(v)}</span>;
}

function SectionBody({ s }: { s: Section }) {
  if (s.rows.length === 0) {
    return <p className="text-sm text-neutral-500">{s.note ?? 'Nothing saved yet.'}</p>;
  }
  if (s.rows.length === 1) {
    const row = Object.fromEntries(Object.entries(s.rows[0]).filter(([k]) => !RAW_FIELD.test(k)));
    return (
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(row).map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs uppercase tracking-wider text-neutral-500">{label(k)}</dt>
            <dd className="mt-0.5 text-neutral-900"><Value k={k} v={v} /></dd>
          </div>
        ))}
      </dl>
    );
  }
  const columns = Array.from(new Set(s.rows.flatMap((r) => Object.keys(r)))).filter((c) => !RAW_FIELD.test(c));
  return (
    <>
      <div className="overflow-x-auto rounded-lg border border-neutral-200">
        <table className="min-w-full text-xs">
          <thead>
            <tr className="bg-neutral-50 text-left uppercase tracking-wider text-neutral-500">
              {columns.map((c) => (
                <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">{label(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {s.rows.map((r, i) => (
              <tr key={String(r.id ?? i)} className="border-t border-neutral-100 align-top">
                {columns.map((c) => (
                  <td key={c} className="px-3 py-2 text-neutral-800"><Value k={c} v={r[c]} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {s.note && <p className="mt-2 text-xs text-neutral-500">{s.note}</p>}
    </>
  );
}

export function FullRecord({ userId, groups }: { userId: string; groups?: Section['group'][] }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['user-full-record', userId],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users/${userId}/full`, { credentials: 'same-origin' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((body as any)?.error ?? `Request failed (${res.status})`);
      return body as { sections: Section[] };
    },
    enabled: !!userId,
  });
  const [open, setOpen] = useState<Record<string, boolean>>({});

  if (isLoading) return <p className="text-sm text-neutral-500">Loading full record…</p>;
  if (error) return <p className="text-sm text-red-600">{(error as Error).message}</p>;

  const sections = (data?.sections ?? []).filter((s) => !groups || groups.includes(s.group));
  const byGroup = new Map<Section['group'], Section[]>();
  for (const s of sections) byGroup.set(s.group, [...(byGroup.get(s.group) ?? []), s]);

  return (
    <div className="space-y-6">
      {[...byGroup.entries()].map(([group, list]) => (
        <div key={group} className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{GROUP_LABEL[group]}</h3>
          {list.map((s) => {
            const isOpen = open[s.key] ?? (s.rows.length <= 1);
            return (
              <div key={s.key} className="rounded-xl border border-neutral-200 bg-white">
                <button
                  type="button"
                  onClick={() => setOpen((o) => ({ ...o, [s.key]: !isOpen }))}
                  className="flex w-full items-center justify-between px-4 py-3 text-left"
                >
                  <span className="text-sm font-semibold text-neutral-900">
                    {s.title}
                    <span className="ml-2 text-xs font-normal text-neutral-500">
                      {s.rows.length === 1 ? '' : `${s.rows.length}`}
                    </span>
                  </span>
                  {isOpen ? <ChevronDown className="h-4 w-4 text-neutral-400" /> : <ChevronRight className="h-4 w-4 text-neutral-400" />}
                </button>
                {isOpen && (
                  <div className="border-t border-neutral-100 px-4 py-4">
                    <SectionBody s={s} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
