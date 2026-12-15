import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import type { ToastVariant } from '../types/signalreach';

const variantStyles: Record<
  ToastVariant,
  {
    icon: typeof Info;
    badgeClass: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    badgeClass: 'bg-[#34D399] text-black border-2 border-black',
  },
  info: {
    icon: Info,
    badgeClass: 'bg-[#2563EB] text-white border-2 border-black',
  },
  warning: {
    icon: AlertCircle,
    badgeClass: 'bg-[#FACC15] text-black border-2 border-black',
  },
};

export function ToastStack() {
  const { toasts, dismissToast } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-5 right-5 z-50 flex flex-col gap-3 w-full max-w-sm pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const style = variantStyles[toast.variant];
        const Icon = style.icon;

        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto neo-card flex items-start gap-3 px-4 py-3.5 transition-all duration-200"
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${style.badgeClass}`}
              aria-hidden="true"
            >
              <Icon className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display text-sm font-bold text-black dark:text-white leading-snug">
                {toast.title}
              </p>
              {toast.description && (
                <p className="mt-1 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="p-1 -m-1 rounded-md text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
