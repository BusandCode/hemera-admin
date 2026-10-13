'use client';

import { useEffect, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { _subscribeConfirm, _resolveConfirm } from '@/lib/confirm';

type State = {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
} | null;

export function ConfirmHost() {
  const [state, setState] = useState<State>(null);

  useEffect(() => _subscribeConfirm(setState), []);

  return (
    <AlertDialog open={!!state} onOpenChange={(open) => !open && _resolveConfirm(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{state?.title}</AlertDialogTitle>
          {state?.description && (
            <AlertDialogDescription>{state.description}</AlertDialogDescription>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => _resolveConfirm(false)}>
            {state?.cancelLabel ?? 'Cancel'}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => _resolveConfirm(true)}
            className={
              state?.destructive
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'bg-[#E23A2E] text-white hover:bg-[#C92E23]'
            }
          >
            {state?.confirmLabel ?? 'Confirm'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
