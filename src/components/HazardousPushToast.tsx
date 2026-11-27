import { useEffect, useState } from 'react';
import { BellRing, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export interface HazardousPushNotification {
  id: string;
  city: string;
  previousAqi: number | null;
  currentAqi: number;
  pm25Ug: number;
  isSimulated: boolean;
}

interface HazardousPushToastProps {
  notification: HazardousPushNotification | null;
  onDismiss: () => void;
  onOpenIndoor: () => void;
  onResetSimulation?: () => void;
}

export function HazardousPushToast({
  notification,
  onDismiss,
  onOpenIndoor,
  onResetSimulation,
}: HazardousPushToastProps) {
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    if (!notification || isPaused) {
      return;
    }
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 14000);
    return () => window.clearTimeout(timer);
  }, [notification, isPaused, onDismiss]);

  return (
    <div
      aria-live="assertive"
      aria-atomic="true"
      className="fixed bottom-5 right-5 z-50 w-[min(92vw,25rem)] pointer-events-none"
    >
      <AnimatePresence>
        {notification && (
          <motion.aside
            key={notification.id}
            role="alert"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            className="pointer-events-auto bg-white border border-rose-300 rounded-xl shadow-lg overflow-hidden"
          >
            {/* Simulated Push Header Bar */}
            <div className="bg-rose-950 text-white px-4 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-medium min-w-0">
                <BellRing className="w-3.5 h-3.5 text-rose-300 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  FreshAir Push Alert ·{' '}
                  {notification.isSimulated ? 'Simulated' : 'Live Threshold'}
                </span>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss hazardous air quality notification"
                className="p-1 text-rose-200 hover:text-white rounded-md hover:bg-rose-900 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Notification Content */}
            <div className="p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-rose-700" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-rose-800">
                    Hazardous Air Quality · {notification.city}
                  </div>
                  <div className="font-display text-sm font-semibold text-slate-900 mt-0.5">
                    {notification.previousAqi !== null &&
                    notification.previousAqi < 300 ? (
                      <span>
                        AQI surged{' '}
                        <span className="font-mono tabular-nums">
                          {notification.previousAqi} → {notification.currentAqi}
                        </span>
                      </span>
                    ) : (
                      <span>
                        Emergency Level:{' '}
                        <span className="font-mono tabular-nums">
                          AQI {notification.currentAqi}
                        </span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed mt-1">
                    PM2.5 is{' '}
                    <span className="font-mono font-medium text-slate-800 tabular-nums">
                      {notification.pm25Ug} µg/m³
                    </span>
                    . Seal windows now, run HEPA filtration on High, and avoid outdoor exposure.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onOpenIndoor}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg transition-colors cursor-pointer"
                >
                  Open Indoor Protections
                </button>

                {notification.isSimulated && onResetSimulation && (
                  <button
                    type="button"
                    onClick={onResetSimulation}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Restore Normal AQI</span>
                  </button>
                )}
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
