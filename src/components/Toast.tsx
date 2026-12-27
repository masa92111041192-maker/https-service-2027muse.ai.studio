import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  tone: ToastTone;
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const toneStyles =
    toast.tone === 'success'
      ? 'bg-[#1A221E] text-white border-[#1A221E]'
      : toast.tone === 'error'
        ? 'bg-[#B42318] text-white border-[#991B1B]'
        : 'bg-white text-[#1A221E] border-[#CBD2CC]';

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'error'
        ? AlertCircle
        : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-4 right-4 bottom-[76px] md:left-auto md:right-6 md:bottom-6 md:max-w-sm z-50 pointer-events-none"
    >
      <div
        className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg transition-all ${toneStyles}`}
      >
        <Icon className="w-5 h-5 shrink-0" />
        <p className="text-[14px] font-medium leading-snug flex-1">{toast.text}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="通知を閉じる"
          className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg opacity-80 hover:opacity-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
