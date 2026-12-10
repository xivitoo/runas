import React from 'react';
import { CloseIcon, DownloadIcon } from './Icons';

interface InstallGuideModalProps {
  open: boolean;
  isIOS: boolean;
  canNativeInstall: boolean;
  onNativeInstall: () => void;
  onClose: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({
  open,
  isIOS,
  canNativeInstall,
  onNativeInstall,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-pwa-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-5 text-neutral-950 shadow-2xl dark:border-neutral-800 dark:bg-[#171717] dark:text-neutral-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
              alt="Runas by XivIoT"
              className="mono-filter h-11 w-11 rounded-xl border border-neutral-200 object-cover dark:border-neutral-800"
            />
            <div>
              <h2 id="install-pwa-title" className="text-base font-semibold leading-tight">
                Instalar Runas by XivIoT
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Acceso directo y consulta sin conexión
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de instalación"
            className="flex h-11 w-11 items-center justify-center rounded-xl text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 active:scale-[0.98] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-100"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
          {canNativeInstall ? (
            <div className="space-y-3">
              <p>
                Tu navegador permite instalar la aplicación directamente como programa independiente con caché local sin conexión.
              </p>
              <button
                type="button"
                onClick={onNativeInstall}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 text-xs font-semibold text-white transition-all duration-150 hover:bg-neutral-800 active:scale-[0.98] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
              >
                <DownloadIcon className="h-4 w-4" />
                <span>Instalar aplicación ahora</span>
              </button>
            </div>
          ) : isIOS ? (
            <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#0f0f0f]">
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                Pasos en iPhone / iPad (Safari):
              </p>
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>Pulsa el botón Compartir en la barra inferior o superior de Safari.</li>
                <li>Desplázate hacia abajo y selecciona Añadir a la pantalla de inicio.</li>
                <li>Confirma pulsando Añadir en la esquina superior derecha.</li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 dark:border-neutral-800 dark:bg-[#0f0f0f]">
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">
                Instalación en escritorio (Chrome, Edge, Brave):
              </p>
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>Pulsa el icono de instalar aplicación situado en el extremo derecho de la barra de direcciones.</li>
                <li>O abre el menú del navegador y elige Guardar y compartir / Instalar Runas by XivIoT.</li>
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
