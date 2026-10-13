'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useSendCampaign } from '@/lib/queries/notifications';
import { confirmDialog } from '@/lib/confirm';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

const NIGERIAN_STATES = [
  'Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River',
  'Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano',
  'Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo',
  'Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara',
];

export default function NewCampaignPage() {
  const router = useRouter();
  const send = useSendCampaign();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('promotion');
  const [scope, setScope] = useState<'all' | 'state'>('all');
  const [state, setState] = useState('');
  const [push, setPush] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!title.trim()) return setError('Title is required.');
    if (!body.trim()) return setError('Body is required.');
    if (scope === 'state' && !state) return setError('Pick a state.');

    const ok = await confirmDialog({
      title: 'Send campaign now?',
      description: `"${title}" will be delivered to ${scope === 'all' ? 'ALL users' : `users in ${state}`}. This cannot be undone.`,
      confirmLabel: 'Send now',
    });
    if (!ok) return;

    try {
      const result = await send.mutateAsync({
        title: title.trim(),
        body: body.trim(),
        category,
        audience: scope === 'all' ? { scope: 'all' } : { scope: 'state', state },
        push,
      });
      toast.success(`Sent to ${result.recipients} users`);
      router.push(`/admin/notifications/${result.campaign_id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Send failed.';
      setError(msg);
      toast.error(msg);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/admin/notifications"
        className="inline-flex items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to campaigns
      </Link>

      <div>
        <h1 className="text-2xl font-semibold text-neutral-900">New campaign</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Compose and send a notification to a group of users.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-xl border border-neutral-200 bg-white p-6"
      >
        <div className="space-y-2">
          <Label>Title</Label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. 20% off your next E-Wash order"
            required
          />
        </div>

        <div className="space-y-2">
          <Label>Body</Label>
          <Textarea
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Keep it short and clear."
            required
          />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Category</Label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
            >
              <option value="promotion">Promotion</option>
              <option value="system">System</option>
              <option value="order">Order update</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label>Audience</Label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as any)}
              className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
            >
              <option value="all">All users</option>
              <option value="state">Users in a state</option>
            </select>
          </div>
        </div>

        {scope === 'state' && (
          <div className="space-y-2">
            <Label>State</Label>
            <select
              value={state}
              onChange={(e) => setState(e.target.value)}
              className="h-10 w-full rounded-md border border-neutral-200 bg-white px-3 text-sm"
            >
              <option value="">— Pick a state —</option>
              {NIGERIAN_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={push}
            onChange={(e) => setPush(e.target.checked)}
            className="h-4 w-4"
          />
          Also send as a push notification (in-app delivery is always on)
        </label>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <Button
            type="submit"
            disabled={send.isPending}
            className="bg-[#E23A2E] text-white hover:bg-[#C92E23]"
          >
            {send.isPending ? 'Sending…' : 'Send now'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push('/admin/notifications')}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
