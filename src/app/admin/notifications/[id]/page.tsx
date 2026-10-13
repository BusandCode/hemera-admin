'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useCampaign } from '@/lib/queries/notifications';
import { formatDateTime } from '@/lib/utils';

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  const { data, isLoading, error } = useCampaign(params?.id);

  if (isLoading) return <div className="text-sm text-neutral-500">Loading…</div>;
  if (error || !data)
    return (
      <div className="text-sm text-red-600">
        {(error as Error)?.message ?? 'Campaign not found.'}
      </div>
    );

  const { campaign } = data;

  return (
    <div className="space-y-6">
      <Link
        href="/admin/notifications"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to campaigns
      </Link>

      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <h1 className="text-xl font-semibold text-neutral-900">{campaign.title}</h1>
        <p className="mt-2 text-sm text-neutral-700">{campaign.body}</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          <Field label="Status">
            <span className="capitalize">{campaign.status}</span>
          </Field>
          <Field label="Category">{campaign.category}</Field>
          <Field label="Recipients">{campaign.recipient_count}</Field>
          <Field label="Audience">
            {campaign.audience?.scope === 'all'
              ? 'All users'
              : `${campaign.audience?.lga ? campaign.audience.lga + ', ' : ''}${campaign.audience?.state ?? ''}`}
          </Field>
          <Field label="Push sent">{campaign.push_sent ? 'Yes' : 'No'}</Field>
          <Field label="Sent by">{campaign.created_by_name ?? '—'}</Field>
          <Field label="Sent at">
            {campaign.sent_at ? formatDateTime(campaign.sent_at) : '—'}
          </Field>
          <Field label="Created at">{formatDateTime(campaign.created_at)}</Field>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wider text-neutral-500">{label}</p>
      <p className="mt-1 text-neutral-900">{children}</p>
    </div>
  );
}
