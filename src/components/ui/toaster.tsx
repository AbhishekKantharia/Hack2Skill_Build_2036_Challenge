import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { cn } from '@/lib/utils';

const toneConfig = {
  success: { icon: CheckCircle2, ring: 'border-emerald-400/25', bg: 'bg-emerald-500/10', text: 'text-emerald-300' },
  error: { icon: XCircle, ring: 'border-rose-400/25', bg: 'bg-rose-500/10', text: 'text-rose-300' },
  warning: { icon: AlertTriangle, ring: 'border-amber-400/25', bg: 'bg-amber-500/10', text: 'text-amber-300' },
  info: { icon: Info, ring: 'border-blue-400/25', bg: 'bg-blue-500/10', text: 'text-blue-300' },
};

export function Toaster() {
  const toasts = useAppStore((s) => s.toasts);
  const removeToast = useAppStore((s) => s.removeToast);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-end gap-2 p-4 sm:inset-x-auto sm:right-0 sm:w-[380px]">
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const config = toneConfig[toast.tone];
          const Icon = config.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className={cn(
                'pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-[#0B1126]/95 p-3.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl',
                config.ring,
              )}
            >
              <div className={cn('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg', config.bg, config.text)}>
                <Icon size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-medium text-slate-100">{toast.title}</p>
                {toast.description && (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{toast.description}</p>
                )}
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="mt-0.5 grid h-5 w-5 place-items-center rounded text-slate-600 hover:bg-white/[0.06] hover:text-slate-300"
                aria-label="Dismiss notification"
              >
                <X size={12} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
