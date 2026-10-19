// Shows a stored details object (audit info, nested record fields) as short "Label: value" lines
// instead of raw JSON. Raw metadata fields themselves are never shown in admin.

/** Fields that only hold raw technical data; admin pages leave them out. */
export const RAW_FIELD = /^(metadata|meta|raw(_.*)?|.*_json|payload|raw_response|provider_response)$/i;

export function humanLabel(key: string) {
  const text = key
    .replace(/_kobo$/, '')
    .replace(/_/g, ' ')
    .replace(/\bid\b/gi, 'ID')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export function readableValue(key: string, v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'number' && /_kobo$/.test(key)) {
    return '₦' + (v / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 });
  }
  if (typeof v === 'string' && ISO_DATE.test(v)) {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
  }
  if (Array.isArray(v)) {
    if (v.every((x) => x === null || typeof x !== 'object')) return v.map(String).join(', ') || '—';
    return `${v.length} item${v.length === 1 ? '' : 's'}`;
  }
  if (typeof v === 'object') {
    const n = Object.keys(v as object).length;
    return n ? `${n} detail${n === 1 ? '' : 's'}` : '—';
  }
  return String(v);
}

/** Turns { a: 1, b: { c: 2 } } into [["A", "1"], ["B › C", "2"]], skipping raw fields. */
export function readableEntries(value: unknown, prefix = '', depth = 0): [string, string][] {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (RAW_FIELD.test(k)) continue;
    const label = prefix ? `${prefix} › ${humanLabel(k)}` : humanLabel(k);
    if (v && typeof v === 'object' && !Array.isArray(v) && depth < 1) {
      out.push(...readableEntries(v, label, depth + 1));
    } else {
      out.push([label, readableValue(k, v)]);
    }
  }
  return out;
}

export function ReadableDetails({ value, className }: { value: unknown; className?: string }) {
  const entries = readableEntries(value);
  if (entries.length === 0) return <span className="text-neutral-400">—</span>;
  return (
    <dl className={className ?? 'space-y-0.5 text-xs'}>
      {entries.map(([k, v]) => (
        <div key={k} className="flex flex-wrap gap-x-1.5">
          <dt className="text-neutral-500">{k}:</dt>
          <dd className="break-words text-neutral-800">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
