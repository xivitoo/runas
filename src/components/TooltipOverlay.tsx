import React from 'react';
import type { TooltipPayload } from '../types/lol';

interface TooltipOverlayProps {
  tooltip: TooltipPayload | null;
}

export const TooltipOverlay: React.FC<TooltipOverlayProps> = ({ tooltip }) => {
  if (!tooltip) return null;

  const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const viewportH = typeof window !== 'undefined' ? window.innerHeight : 800;

  const width = 280;
  const left = Math.min(Math.max(12, tooltip.x + 14), viewportW - width - 12);
  const preferTop = tooltip.y > viewportH * 0.65;
  const top = preferTop
    ? Math.max(12, tooltip.y - 14)
    : Math.min(viewportH - 140, tooltip.y + 14);

  return (
    <div
      role="tooltip"
      style={{
        left: `${left}px`,
        top: `${top}px`,
        transform: preferTop ? 'translateY(-100%)' : 'none',
        width: `${width}px`,
      }}
      className="pointer-events-none fixed z-50 rounded-2xl border border-neutral-200 bg-white/96 p-3.5 text-neutral-950 shadow-xl backdrop-blur-md dark:border-neutral-800 dark:bg-[#171717]/96 dark:text-neutral-50"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold leading-tight text-neutral-950 dark:text-neutral-50">
            {tooltip.title}
          </div>
          {tooltip.subtitle && (
            <div className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
              {tooltip.subtitle}
            </div>
          )}
        </div>
        {typeof tooltip.goldCost === 'number' && tooltip.goldCost > 0 && (
          <span className="font-mono-tabular shrink-0 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
            {tooltip.goldCost} oro
          </span>
        )}
      </div>
      {tooltip.description && (
        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
          {tooltip.description}
        </p>
      )}
    </div>
  );
};
