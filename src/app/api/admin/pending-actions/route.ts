import { NextResponse } from 'next/server';
import { adminClient, getRequestAdmin } from '@/lib/auth-server';
import { can as allowed } from '@/lib/admin/permissions';

// Things waiting for an admin, for the pop-up shown when the dashboard opens.
// Only what this admin is allowed to act on (by scope). Superadmins see everything.
type Item = { key: string; count: number; title: string; message: string; href: string; cta: string };

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const kindLabel = (c: string | null | undefined) => (String(c ?? '').includes('wash') ? 'E-Wash' : 'E-Chop');

export async function GET() {
  try {
    const admin = await getRequestAdmin();
    if (!admin) return NextResponse.json({ error: 'Not authorized' }, { status: 401 });
    const db = adminClient();
    const can = (p: string | string[]) => allowed(admin, p);
    const since2d = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    const items: Item[] = [];
    const safe = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
      try { return await fn(); } catch { return null; }
    };

    // 1) New partner sign-ups waiting for approval
    if (can(['echop.partners.approve', 'ewash.partners.approve'])) {
      await safe(async () => {
        const { data, count } = await db
          .from('vendors')
          .select('id, business_name, category, created_at', { count: 'exact' })
          .eq('status', 'pending')
          .is('deleted_at', null)
          .in('category', ['echop', 'ewash'].filter((c) => can(`${c}.partners.approve`)))
          .order('created_at', { ascending: false })
          .limit(1);
        const n = count ?? 0;
        const first = (data ?? [])[0] as any;
        if (n > 0 && first) {
          items.push({
            key: 'partner_requests',
            count: n,
            title: n === 1 ? 'New partner sign-up' : `${n} new partner sign-ups`,
            message: n === 1
              ? `${first.business_name} (${kindLabel(first.category)}) signed up and is waiting for your approval.`
              : `${plural(n, 'partner')} are waiting for approval. Latest: ${first.business_name} (${kindLabel(first.category)}).`,
            href: n === 1 ? `/admin/partner-requests/${first.id}` : '/admin/partner-requests',
            cta: 'Review sign-up',
          });
        }
      });
    }

    // 1b) Verification documents waiting for review
    {
      const kinds = ['echop', 'ewash'].filter((c) => can(`${c}.partners.approve`));
      if (kinds.length) {
        await safe(async () => {
          const { data, count, error } = await db
            .from('vendors')
            .select('id, business_name, category, status', { count: 'exact' })
            .eq('verification_status', 'pending')
            .in('category', kinds)
            .order('verification_submitted_at', { ascending: true })
            .limit(1);
          if (error) return;
          const n = count ?? 0;
          const first = (data ?? [])[0] as any;
          if (n > 0 && first) {
            items.push({
              key: 'documents',
              count: n,
              title: n === 1 ? 'Documents to review' : `${n} partners sent documents`,
              message: n === 1
                ? `${first.business_name} (${kindLabel(first.category)}) sent their verification documents.`
                : `${plural(n, 'partner')} sent verification documents. First: ${first.business_name}.`,
              href: first.status === 'pending'
                ? `/admin/partner-requests/${first.id}`
                : `/admin/partners/${String(first.category).includes('wash') ? 'ewash' : 'echop'}/${first.id}`,
              cta: 'Review documents',
            });
          }
        });
      }
    }

    // 2) New stores (E-Chop) waiting for review
    if (can('echop.stores.approve')) {
      await safe(async () => {
        const { data, count } = await db
          .from('stores')
          .select('id, name, vendor_id, submitted_at', { count: 'exact' })
          .eq('status', 'pending')
          .is('deleted_at', null)
          .order('submitted_at', { ascending: false, nullsFirst: false })
          .limit(1);
        const n = count ?? 0;
        const first = (data ?? [])[0] as any;
        if (n > 0 && first) {
          items.push({
            key: 'store_reviews',
            count: n,
            title: n === 1 ? 'New store to review' : `${n} stores to review`,
            message: n === 1
              ? `“${first.name}” created a store and is waiting for your review before customers can see it.`
              : `${plural(n, 'store')} are waiting for review. Latest: “${first.name}”.`,
            href: n === 1 ? `/admin/partners/echop/${first.vendor_id}` : '/admin/partners/echop',
            cta: 'Review store',
          });
        }
      });
    }

    // Thrud: meal videos waiting for review
    if (can('echop.videos.approve')) {
      await safe(async () => {
        const { data, count, error } = await db
          .from('product_videos')
          .select('id, store_id', { count: 'exact' })
          .eq('status', 'pending')
          .order('created_at', { ascending: true })
          .limit(1);
        if (error) return;
        const n = count ?? 0;
        if (n > 0 && (data ?? []).length) {
          items.push({
            key: 'thrud_videos',
            count: n,
            title: n === 1 ? 'New Thrud video to review' : `${n} Thrud videos to review`,
            message: n === 1
              ? 'A restaurant uploaded a meal video. Customers will see it once you approve it.'
              : `${n} meal videos from restaurants are waiting for your approval.`,
            href: '/admin/product-reviews?tab=videos',
            cta: 'Review videos',
          });
        }
      });
    }

    // Our Products: paid orders waiting to be handled
    if (can('shop.orders.manage')) {
      await safe(async () => {
        const { data, count, error } = await db
          .from('shop_orders')
          .select('id, ref, total_kobo', { count: 'exact' })
          .eq('status', 'paid')
          .order('created_at', { ascending: false })
          .limit(1);
        if (error) return;
        const n = count ?? 0;
        const first = (data ?? [])[0] as any;
        if (n > 0 && first) {
          items.push({
            key: 'shop_orders',
            count: n,
            title: n === 1 ? 'New Our Products order' : `${n} new Our Products orders`,
            message: n === 1
              ? `Order #${first.ref} (₦${Math.round(Number(first.total_kobo) / 100).toLocaleString()}) is paid and waiting to be prepared.`
              : `${n} paid orders are waiting to be prepared. Latest: #${first.ref}.`,
            href: '/admin/shop-orders',
            cta: 'Open orders',
          });
        }
      });
    }

    // 3) Product requests
    if (can('echop.product_requests.approve')) {
      await safe(async () => {
        const { data, count, error } = await db
          .from('products')
          .select('id, name, store_id', { count: 'exact' })
          .eq('review_status', 'pending')
          .order('review_submitted_at', { ascending: false, nullsFirst: false })
          .limit(1);
        if (error) return;
        const n = count ?? 0;
        const first = (data ?? [])[0] as any;
        if (n > 0 && first) {
          const { data: s } = await db.from('stores').select('name').eq('id', first.store_id).maybeSingle();
          const from = (s as any)?.name ? ` from ${(s as any).name}` : '';
          items.push({
            key: 'product_requests',
            count: n,
            title: n === 1 ? 'New food request' : `${n} food requests`,
            message: n === 1
              ? `“${first.name}”${from} is waiting for your review before customers can see it.`
              : `${plural(n, 'food item')} are waiting for review. Latest: “${first.name}”${from}.`,
            href: '/admin/product-reviews',
            cta: 'Review food',
          });
        }
      });
    }

    // 4) Partner withdrawal requests
    if (can('finance.partner_withdrawals.approve')) {
      await safe(async () => {
        const { data } = await db
          .from('vendor_payouts')
          .select('amount_kobo')
          .in('status', ['pending', 'processing']);
        const rows = (data ?? []) as any[];
        if (rows.length) {
          const total = rows.reduce((s, r) => s + Number(r.amount_kobo ?? 0), 0) / 100;
          items.push({
            key: 'partner_withdrawals',
            count: rows.length,
            title: rows.length === 1 ? 'Partner withdrawal request' : `${rows.length} partner withdrawal requests`,
            message: `Partners asked to withdraw ₦${total.toLocaleString('en-NG')} in total. Send the money, then mark it as paid.`,
            href: '/admin/partner-payouts',
            cta: 'Open partner withdrawals',
          });
        }
      });

      // 5) Customer withdrawal requests
      if (can('finance.customer_withdrawals.approve')) await safe(async () => {
        const { data } = await db.from('withdrawal_requests').select('amount_kobo').eq('status', 'pending');
        const rows = (data ?? []) as any[];
        if (rows.length) {
          const total = rows.reduce((s, r) => s + Number(r.amount_kobo ?? 0), 0) / 100;
          items.push({
            key: 'customer_withdrawals',
            count: rows.length,
            title: rows.length === 1 ? 'Customer withdrawal request' : `${rows.length} customer withdrawal requests`,
            message: `Customers asked to withdraw ₦${total.toLocaleString('en-NG')} in total from their wallets.`,
            href: '/admin/withdrawals',
            cta: 'Open customer withdrawals',
          });
        }
      });
    }

    // 6) Support chats waiting for a reply (customer or partner wrote last, in the last 2 days)
    if (can('support.chat.reply')) {
      await safe(async () => {
        const { data } = await db
          .from('support_messages')
          .select('user_id, sender, created_at')
          .gte('created_at', since2d)
          .order('created_at', { ascending: false })
          .limit(500);
        const last = new Map<string, string>();
        for (const m of (data ?? []) as any[]) if (!last.has(m.user_id)) last.set(m.user_id, m.sender);
        const waiting = [...last.entries()].filter(([, s]) => s === 'user').map(([u]) => u);
        if (waiting.length) {
          items.push({
            key: 'support',
            count: waiting.length,
            title: waiting.length === 1 ? 'New support message' : `${waiting.length} chats waiting for a reply`,
            message: waiting.length === 1
              ? 'Someone sent a message in Live Chat and is waiting for a reply.'
              : `${plural(waiting.length, 'person', 'people')} are waiting for a reply in Live Chat.`,
            href: waiting.length === 1 ? `/admin/support/${waiting[0]}` : '/admin/support',
            cta: 'Open chat',
          });
        }
      });
    }

    // 7) Dispatch alerts (late kitchens, timeouts, ready for pickup…) not yet seen
    if (can(['echop.dispatch.view', 'ewash.dispatch.view'])) {
      await safe(async () => {
        const { count, data } = await db
          .from('order_notifications')
          .select('title', { count: 'exact' })
          .eq('audience', 'admin')
          .is('seen_at', null)
          .gte('created_at', since2d)
          .order('created_at', { ascending: false })
          .limit(1);
        const n = count ?? 0;
        if (n > 0) {
          items.push({
            key: 'dispatch',
            count: n,
            title: n === 1 ? 'Order alert' : `${n} order alerts`,
            message: `${(data ?? [])[0] ? `Latest: ${((data ?? [])[0] as any).title}. ` : ''}Check Dispatch.`,
            href: '/admin/dispatch',
            cta: 'Open Dispatch',
          });
        }
      });
    }

    return NextResponse.json({ items });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[pending actions]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
