import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RotateCcw, X } from 'lucide-react';

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  onConfirm: () => Promise<void> | void;
}

interface ConfirmActionModalProps {
  dialog: ConfirmDialogState | null;
  busy?: boolean;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  dialog,
  busy = false,
  onCancel,
}) => {
  useEffect(() => {
    if (!dialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, busy, onCancel]);

  if (!dialog) return null;
  const isDanger = dialog.tone !== 'neutral';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={dialog.title}
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#121417]/40 backdrop-blur-sm animate-reveal"
      onClick={() => !busy && onCancel()}
    >
      <div
        className="w-full max-w-md glass-panel rounded-[26px] border border-white/85 shadow-[0_30px_70px_-24px_rgba(18,20,23,0.4)] p-6 sm:p-7 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${
              isDanger
                ? 'bg-[#FEF2F2] border-[#DC2626]/25 text-[#B91C1C]'
                : 'bg-[#F5F5F5] border-black/12 text-[#121417]'
            }`}
          >
            <AlertTriangle className="w-4.5 h-4.5" aria-hidden="true" />
          </div>
          <div className="space-y-1.5 min-w-0">
            <h3 className="font-display text-xl font-light text-[#121417] leading-snug">
              {dialog.title}
            </h3>
            <p className="text-xs font-light text-[#434950] leading-relaxed">
              {dialog.description}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="glass-btn-secondary rounded-full px-5 py-2.5 text-[11px] uppercase tracking-[0.15em] cursor-pointer disabled:opacity-50"
          >
            {dialog.cancelLabel || 'Cancel'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void dialog.onConfirm()}
            className={`rounded-full px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.15em] text-white inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 transition-colors ${
              isDanger
                ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                : 'bg-[#121417] hover:bg-black'
            }`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{dialog.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export interface UndoToastState {
  id: number;
  message: string;
  undoLabel?: string;
  durationMs?: number;
  onUndo: () => Promise<void>;
}

interface UndoToastBarProps {
  toast: UndoToastState | null;
  onDismiss: () => void;
  onUndone?: () => void;
}

export const UndoToastBar: React.FC<UndoToastBarProps> = ({
  toast,
  onDismiss,
}) => {
  const [undoing, setUndoing] = useState(false);
  const [progress, setProgress] = useState(100);

  useEffect(() => {
    if (!toast) return;
    setUndoing(false);
    setProgress(100);
    const totalMs = toast.durationMs ?? 10000;
    const start = Date.now();
    const tick = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(0, 100 - (elapsed / totalMs) * 100);
      setProgress(remaining);
      if (elapsed >= totalMs) {
        window.clearInterval(tick);
        onDismiss();
      }
    }, 60);
    return () => window.clearInterval(tick);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const handleUndoClick = async () => {
    if (undoing) return;
    setUndoing(true);
    try {
      await toast.onUndo();
    } finally {
      setUndoing(false);
      onDismiss();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl bg-[#121417]/95 text-white shadow-[0_20px_50px_-15px_rgba(0,0,0,0.5)] border border-white/15 backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <p className="text-xs font-light text-white/95 leading-snug min-w-0 truncate">
          {toast.message}
        </p>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={undoing}
            onClick={() => void handleUndoClick()}
            className="rounded-full bg-white text-[#121417] hover:bg-white/90 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
          >
            {undoing ? (
              <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{toast.undoLabel || 'Undo'}</span>
          </button>
          <button
            type="button"
            disabled={undoing}
            onClick={onDismiss}
            aria-label="Dismiss"
            className="p-1.5 text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="h-[2.5px] w-full bg-white/10">
        <div
          className="h-full bg-white/80 transition-[width] duration-75 ease-linear"
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  );
};
