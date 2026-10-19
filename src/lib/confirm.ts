'use client';

// Hemera admin confirmation modal.
//
//   const ok = await confirmDialog({ title, description, confirmLabel, destructive });
//
// Shows a designed pop-up over the page (blurred backdrop, icon, title, message, two
// buttons) and resolves true when confirmed, false when cancelled (Cancel, Esc, or a
// click outside). No provider needed: it mounts itself when called.
import { createElement as h, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

export type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red styling for actions that remove, reject, suspend or can't be undone. */
  destructive?: boolean;
  /** Optional: 'info' (default), 'warning' or 'success' icon when not destructive. */
  tone?: 'info' | 'warning' | 'success';
};

const C = {
  navy: '#0B1020',
  navyHover: '#1C2440',
  red: '#E23A2E',
  redHover: '#C92E23',
  redSoft: 'rgba(226,58,46,0.10)',
  amberSoft: 'rgba(245,158,11,0.14)',
  amber: '#B45309',
  greenSoft: 'rgba(16,185,129,0.12)',
  green: '#047857',
  navySoft: 'rgba(11,16,32,0.07)',
  text: '#171717',
  muted: '#525252',
  border: '#E5E5E5',
};

const ICONS = {
  // alert-triangle
  danger: 'M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
  warning: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 8v4M12 16h.01',
  success: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4 12 14.01l-3-3',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01',
};

function Icon({ path, color }: { path: string; color: string }) {
  return h(
    'svg',
    { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    h('path', { d: path }),
  );
}

function ConfirmModal({ opts, onDone }: { opts: ConfirmOptions; onDone: (ok: boolean) => void }) {
  const [shown, setShown] = useState(false);
  const [hoverOk, setHoverOk] = useState(false);
  const [hoverCancel, setHoverCancel] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);

  const close = (ok: boolean) => {
    if (closing.current) return;
    closing.current = true;
    setShown(false);
    setTimeout(() => onDone(ok), 160);
  };

  useEffect(() => {
    const t = requestAnimationFrame(() => setShown(true));
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); close(false); }
      if (e.key === 'Enter') { e.preventDefault(); close(true); }
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      cancelAnimationFrame(t);
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const danger = !!opts.destructive;
  const tone = danger ? 'danger' : opts.tone ?? 'info';
  const iconBg = { danger: C.redSoft, warning: C.amberSoft, success: C.greenSoft, info: C.navySoft }[tone];
  const iconColor = { danger: C.red, warning: C.amber, success: C.green, info: C.navy }[tone];
  const okBg = danger ? (hoverOk ? C.redHover : C.red) : hoverOk ? C.navyHover : C.navy;

  return h(
    'div',
    {
      role: 'presentation',
      onMouseDown: (e: { target: unknown; currentTarget: unknown }) => { if (e.target === e.currentTarget) close(false); },
      style: {
        position: 'fixed', inset: 0, zIndex: 10000,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
        background: 'rgba(11,16,32,0.45)',
        backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)',
        opacity: shown ? 1 : 0, transition: 'opacity 160ms ease',
        fontFamily: 'inherit',
      },
    },
    h(
      'div',
      {
        role: 'alertdialog',
        'aria-modal': true,
        'aria-labelledby': 'hemera-confirm-title',
        'aria-describedby': opts.description ? 'hemera-confirm-desc' : undefined,
        style: {
          width: '100%', maxWidth: 420, background: '#fff', borderRadius: 18,
          boxShadow: '0 24px 60px rgba(11,16,32,0.25), 0 2px 6px rgba(11,16,32,0.08)',
          padding: 24, transform: shown ? 'translateY(0) scale(1)' : 'translateY(8px) scale(0.97)',
          transition: 'transform 180ms cubic-bezier(.2,.8,.2,1)',
        },
      },
      h(
        'div',
        { style: { display: 'flex', gap: 14, alignItems: 'flex-start' } },
        h(
          'div',
          { style: { flexShrink: 0, width: 44, height: 44, borderRadius: 12, background: iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center' } },
          h(Icon, { path: ICONS[tone], color: iconColor }),
        ),
        h(
          'div',
          { style: { minWidth: 0, paddingTop: 2 } },
          h('h2', { id: 'hemera-confirm-title', style: { margin: 0, fontSize: 17, fontWeight: 600, color: C.text, lineHeight: 1.35 } }, opts.title),
          opts.description
            ? h('p', { id: 'hemera-confirm-desc', style: { margin: '6px 0 0', fontSize: 14, color: C.muted, lineHeight: 1.5, whiteSpace: 'pre-line' } }, opts.description)
            : null,
        ),
      ),
      h(
        'div',
        { style: { display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 22, flexWrap: 'wrap' } },
        h(
          'button',
          {
            type: 'button',
            onClick: () => close(false),
            onMouseEnter: () => setHoverCancel(true),
            onMouseLeave: () => setHoverCancel(false),
            style: {
              height: 40, padding: '0 16px', borderRadius: 10, border: `1px solid ${C.border}`,
              background: hoverCancel ? '#F5F5F5' : '#fff', color: C.text, fontSize: 14, fontWeight: 500, cursor: 'pointer',
            },
          },
          opts.cancelLabel ?? 'Cancel',
        ),
        h(
          'button',
          {
            ref: okRef,
            type: 'button',
            onClick: () => close(true),
            onMouseEnter: () => setHoverOk(true),
            onMouseLeave: () => setHoverOk(false),
            style: {
              height: 40, padding: '0 18px', borderRadius: 10, border: 'none',
              background: okBg, color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer',
              boxShadow: danger ? '0 4px 12px rgba(226,58,46,0.28)' : '0 4px 12px rgba(11,16,32,0.18)',
            },
          },
          opts.confirmLabel ?? 'Confirm',
        ),
      ),
    ),
  );
}

let open = false;

/** Ask the admin to confirm an action. Resolves true (confirm) or false (cancel). */
export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return Promise.resolve(false);
  if (open) return Promise.resolve(false); // one at a time (stops double clicks opening two)
  open = true;
  return new Promise<boolean>((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const done = (ok: boolean) => {
      open = false;
      root.unmount();
      host.remove();
      resolve(ok);
    };
    root.render(h(ConfirmModal, { opts, onDone: done }));
  });
}

// Kept for components/admin/confirm-host.tsx (the previous confirmation host). That host now never
// opens: every confirmation uses the modal above. These do nothing on purpose.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function _subscribeConfirm(..._args: any[]): () => void {
  return () => {};
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function _resolveConfirm(..._args: any[]): void {}
