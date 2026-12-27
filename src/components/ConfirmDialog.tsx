import { useEffect } from 'react';
import { X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  zIndexClassName?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'キャンセル',
  destructive = false,
  zIndexClassName = 'z-50',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClassName} flex items-end md:items-center justify-center p-0 md:p-4 bg-[#101714]/45 backdrop-blur-[2px]`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      onClick={onCancel}
    >
      <div
        className="w-full md:max-w-md bg-white rounded-t-3xl md:rounded-2xl border border-[#DFE4DF] shadow-xl p-6 pb-8 md:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:hidden w-10 h-1 bg-[#CFD6CF] rounded-full mx-auto -mt-2 mb-4" />
        <div className="flex items-start justify-between gap-4">
          <h2 id="confirm-dialog-title" className="text-[18px] font-bold text-[#1A221E] leading-snug">
            {title}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="閉じる"
            className="min-w-[40px] min-h-[40px] -mt-2 -mr-2 flex items-center justify-center rounded-xl text-[#5C6963] hover:bg-[#ECEFE9] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="mt-3 text-[15px] leading-relaxed text-[#4A5751]">{description}</p>

        <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] sm:min-h-[44px] px-5 rounded-xl border border-[#D4DBD4] bg-white text-[15px] font-medium text-[#1A221E] hover:bg-[#ECEFE9] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[48px] sm:min-h-[44px] px-5 rounded-xl text-[15px] font-medium text-white transition-colors cursor-pointer ${
              destructive
                ? 'bg-[#B42318] hover:bg-[#911C13]'
                : 'bg-[#1B5E3C] hover:bg-[#14482E]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
