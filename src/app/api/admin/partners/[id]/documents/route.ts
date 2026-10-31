import { NextResponse, type NextRequest } from 'next/server';
import { adminClient, getRequestAdmin, requireAdminOrThrow } from '@/lib/auth-server';
import { writeAudit } from '@/lib/admin/audit';
import { can, domainOf } from '@/lib/admin/permissions';

// Verify Business documents of one partner. Each document is reviewed on its own:
//   GET  → overall status, the documents this partner must send, each one with its status and a link (1 hour)
//   POST → { doc_type, action: 'verify' | 'reject' | 'reset', reason }
// The database works out the overall status (Verified once every required document is verified).

const DOC_LABELS: Record<string, string> = {
  nin: 'NIN',
  cac: 'CAC certificate',
  utility: 'Utility bill',
  tin: 'Tax ID (TIN)',
  student_id: 'Student ID',
  passport: 'Passport photograph',
};

function required(category: string, student: boolean): string[] {
  if (domainOf(category) === 'ewash' && student) return ['student_id', 'nin', 'utility', 'passport'];
  return ['nin', 'cac', 'utility', 'tin'];
}

async function load(db: any, id: string) {
  const { data, error } = await db.from('vendors').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as any;
}

const needsUpdate = (msg: string) =>
  /partner_documents|verification|reject_reason|column/.test(msg)
    ? 'Run the latest database update (hemera_document_review.sql) first.'
    : msg;

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);
    const { id } = await params;
    const db = adminClient();
    const v = await load(db, id);
    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });
    if (!can(admin, `${domainOf(v.category)}.partners.view`)) {
      return NextResponse.json({ error: "You don't have access to this." }, { status: 403 });
    }
    const { data: docs, error } = await db.from('partner_documents').select('*').eq('vendor_id', id);
    if (error) return NextResponse.json({ error: needsUpdate(error.message) }, { status: 500 });

    const byType = new Map(((docs ?? []) as any[]).map((d) => [d.doc_type, d]));
    const needed = required(v.category, !!v.is_student);
    const types = [...needed, ...[...byType.keys()].filter((t) => !needed.includes(t))];

    const documents = await Promise.all(
      types.map(async (t) => {
        const d = byType.get(t);
        let url: string | null = null;
        if (d?.file_path) {
          const { data: signed } = await db.storage.from('partner-docs').createSignedUrl(d.file_path, 3600);
          url = signed?.signedUrl ?? null;
        }
        return {
          type: t,
          label: DOC_LABELS[t] ?? t,
          required: needed.includes(t),
          uploaded: !!d,
          status: (d?.status ?? 'missing') as 'missing' | 'pending' | 'verified' | 'rejected',
          reason: d?.reject_reason ?? null,
          number: d?.doc_number ?? null,
          url,
          is_pdf: /\.pdf$/i.test(String(d?.file_path ?? '')),
          uploaded_at: d?.created_at ?? null,
          reviewed_at: d?.reviewed_at ?? null,
        };
      }),
    );

    return NextResponse.json({
      status: v.verification_status ?? 'not_submitted',
      note: v.verification_note ?? null,
      waived: !!v.verification_waived,
      submitted_at: v.verification_submitted_at ?? null,
      reviewed_at: v.verification_reviewed_at ?? null,
      is_student: !!v.is_student,
      category: domainOf(v.category),
      partner_status: v.status,
      can_review: can(admin, `${domainOf(v.category)}.partners.approve`),
      documents,
    });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner documents]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getRequestAdmin();
    requireAdminOrThrow(admin);
    const { id } = await params;
    const body = (await request.json().catch(() => ({}))) as any;
    const docType = String(body?.doc_type ?? '');
    const action = ['verify', 'reject', 'reset'].includes(body?.action) ? (body.action as string) : null;
    const reason = String(body?.reason ?? '').trim().slice(0, 300);
    if (!action || !DOC_LABELS[docType]) {
      return NextResponse.json({ error: 'Choose a document and verify or reject it.' }, { status: 400 });
    }
    if (action === 'reject' && reason.length < 3) {
      return NextResponse.json({ error: 'Tell the partner why (they see this reason).' }, { status: 400 });
    }

    const db = adminClient();
    const v = await load(db, id);
    if (!v) return NextResponse.json({ error: 'Partner not found' }, { status: 404 });
    if (!can(admin, `${domainOf(v.category)}.partners.approve`)) {
      return NextResponse.json({ error: "You don't have access to this." }, { status: 403 });
    }

    const status = action === 'verify' ? 'verified' : action === 'reject' ? 'rejected' : 'pending';
    const { data: updated, error } = await db
      .from('partner_documents')
      .update({ status, reject_reason: action === 'reject' ? reason : null, reviewed_by: admin!.user_id ?? null })
      .eq('vendor_id', id)
      .eq('doc_type', docType)
      .select('doc_type')
      .maybeSingle();
    if (error) return NextResponse.json({ error: needsUpdate(error.message) }, { status: 500 });
    if (!updated) return NextResponse.json({ error: 'The partner has not uploaded this document yet.' }, { status: 404 });

    await writeAudit({
      admin: admin!,
      action: `partner.document_${action}`,
      targetType: 'vendor',
      targetId: id,
      meta: { business_name: v.business_name, document: DOC_LABELS[docType], reason: reason || undefined },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('[partner document review]', err);
    return NextResponse.json({ error: 'Internal error' }, { status: 500 });
  }
}
