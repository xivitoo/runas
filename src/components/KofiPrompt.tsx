import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CloseIcon, KofiCupIcon } from './Icons';

const INITIAL_DELAY_MS = 120_000;
const REPEAT_DELAY_MS = 600_000;
const KOFI_URL = 'https://ko-fi.com/U1D02BMLEE';

export const KofiPrompt: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const nextShowAtRef = useRef<number>(Date.now() + INITIAL_DELAY_MS);
  const timerRef = useRef<number | null>(null);

  const clearScheduled = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const scheduleNext = useCallback(
    (delayMs: number) => {
      clearScheduled();
      const target = Date.now() + delayMs;
      nextShowAtRef.current = target;
      timerRef.current = window.setTimeout(() => {
        if (document.visibilityState === 'visible') {
          setVisible(true);
        }
      }, delayMs);
    },
    [clearScheduled]
  );

  useEffect(() => {
    scheduleNext(INITIAL_DELAY_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        const remaining = nextShowAtRef.current - Date.now();
        if (remaining <= 0) {
          clearScheduled();
          setVisible(true);
        } else {
          scheduleNext(remaining);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearScheduled();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [clearScheduled, scheduleNext]);

  const handleDismiss = () => {
    setVisible(false);
    scheduleNext(REPEAT_DELAY_MS);
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Apoyar el proyecto"
      className="fixed bottom-20 right-4 z-50 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-neutral-200 bg-white/95 p-4 text-neutral-950 shadow-2xl backdrop-blur-md transition-transform duration-200 lg:bottom-5 dark:border-neutral-800 dark:bg-[#171717]/95 dark:text-neutral-50"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100">
            <KofiCupIcon className="h-4 w-4" />
          </span>
          <p className="text-sm font-semibold leading-snug">Apoya Runas by XivIoT</p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Cerrar aviso de donación"
          className="flex min-h-[44px] min-w-[44px] -mr-2 -mt-2 items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.98] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
        >
          <CloseIcon className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
        Si esta herramienta gratuita y sin anuncios te ayuda a preparar tus partidas, puedes invitar a un café al proyecto.
      </p>

      <div className="mt-3 flex items-center gap-2">
        <a
          href={KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={handleDismiss}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-neutral-800 active:scale-[0.98] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          <KofiCupIcon className="h-4 w-4" />
          <span>Donación</span>
        </a>
        <button
          type="button"
          onClick={handleDismiss}
          className="flex min-h-[44px] items-center justify-center rounded-xl border border-neutral-200 px-3.5 text-xs font-medium text-neutral-700 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
        >
          Ahora no
        </button>
      </div>
    </aside>
  );
};
