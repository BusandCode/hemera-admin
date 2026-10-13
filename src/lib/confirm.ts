/**
 * Promise-based confirm dialog. Use:
 *
 *   const ok = await confirmDialog({
 *     title: 'Delete user?',
 *     description: 'This cannot be undone.',
 *     confirmLabel: 'Delete',
 *     destructive: true,
 *   });
 *   if (!ok) return;
 *
 * Requires <ConfirmHost /> to be mounted somewhere in the tree.
 */
type Pending = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  resolve: (ok: boolean) => void;
};

let pending: Pending | null = null;
let notify: ((p: Pending | null) => void) | null = null;

export function confirmDialog(opts: {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
}): Promise<boolean> {
  return new Promise((resolve) => {
    pending = { ...opts, resolve };
    notify?.(pending);
  });
}

export function _subscribeConfirm(fn: (p: Pending | null) => void) {
  notify = fn;
  if (pending) fn(pending);
  return () => {
    notify = null;
  };
}

export function _resolveConfirm(ok: boolean) {
  const p = pending;
  pending = null;
  notify?.(null);
  p?.resolve(ok);
}
