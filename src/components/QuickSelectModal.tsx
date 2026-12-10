import React, { useMemo, useState } from 'react';
import { getChampionIconUrl } from '../services/dataService';
import {
  ROLE_LABELS,
  ROLE_ORDER,
  TAG_LABELS,
  type BuildsDataset,
  type DDragonBundle,
  type RoleKey,
} from '../types/lol';
import { ArrowLeftIcon, CloseIcon, SearchIcon } from './Icons';

interface QuickSelectModalProps {
  open: boolean;
  ddragon: DDragonBundle;
  builds: BuildsDataset;
  onSelectChampion: (championId: string, role?: RoleKey | null) => void;
  onClose: () => void;
}

export const QuickSelectModal: React.FC<QuickSelectModalProps> = ({
  open,
  ddragon,
  builds,
  onSelectChampion,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleKey | 'ALL'>('ALL');

  const filteredChampions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(builds.champions)
      .filter((c) => {
        if (roleFilter !== 'ALL' && builds.totalMatchesAnalyzed > 0) {
          if (!c.roles[roleFilter]) return false;
        }
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.tags.some((t) => (TAG_LABELS[t] || t).toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [builds.champions, builds.totalMatchesAnalyzed, query, roleFilter]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-select-title"
      className="fixed inset-0 z-50 flex flex-col bg-neutral-50/98 text-neutral-950 backdrop-blur-md dark:bg-[#0f0f0f]/98 dark:text-neutral-50"
    >
      {/* Cabecera del modal */}
      <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
            alt="Runas by XivIoT"
            className="mono-filter h-11 w-11 shrink-0 rounded-xl border border-neutral-200 object-cover dark:border-neutral-800"
          />
          <div className="min-w-0">
            <h2 id="quick-select-title" className="truncate text-base font-bold leading-tight">
              Selector rápido · Runas by XivIoT
            </h2>
            <p className="font-mono-tabular truncate text-xs text-neutral-500 dark:text-neutral-400">
              Parche {builds.patch} · {Object.keys(builds.champions).length} campeones
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href="https://xiviot.com/"
            aria-label="Volver a la Suite"
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-200 px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] whitespace-nowrap dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>Volver a la Suite</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector"
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-200 text-neutral-800 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Buscador + Filtros */}
      <div className="mx-auto w-full max-w-4xl space-y-3 px-4 pt-4">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 dark:text-neutral-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar campeón o clase (Mago, Luchador, Tirador...)"
            autoFocus
            className="min-h-[46px] w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 text-sm text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:border-neutral-800 dark:bg-[#171717] dark:text-neutral-50 dark:placeholder:text-neutral-400 dark:focus:ring-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
              roleFilter === 'ALL'
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#171717] dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            Todos
          </button>
          {ROLE_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                roleFilter === r
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#171717] dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>
      </div>

      {/* Rejilla de campeones */}
      <div className="native-scroll mx-auto mt-3 w-full max-w-4xl flex-1 overflow-y-auto px-4 pb-8">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {filteredChampions.map((champ) => {
            const meta = ddragon.champions[champ.id];
            const roleKeys = Object.keys(champ.roles) as RoleKey[];
            const primaryRole =
              roleFilter !== 'ALL' && champ.roles[roleFilter]
                ? roleFilter
                : roleKeys.sort(
                    (a, b) => (champ.roles[b]?.matches || 0) - (champ.roles[a]?.matches || 0)
                  )[0] || null;
            const stats = primaryRole ? champ.roles[primaryRole] : null;

            return (
              <button
                key={champ.id}
                type="button"
                onClick={() => {
                  onSelectChampion(champ.id, primaryRole);
                  onClose();
                }}
                className="flex min-h-[62px] items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-left transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:bg-[#171717] dark:hover:bg-[#1f1f1f]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  {meta && (
                    <img
                      src={getChampionIconUrl(ddragon.meta.version, meta.image)}
                      alt={champ.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-11 w-11 shrink-0 rounded-xl border border-neutral-200 object-cover dark:border-neutral-800"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-neutral-950 dark:text-neutral-50">
                      {champ.name}
                    </div>
                    <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {champ.tags.map((t) => TAG_LABELS[t] || t).join(' · ')}
                    </div>
                  </div>
                </div>
                {stats && (
                  <div className="font-mono-tabular shrink-0 text-right text-xs">
                    <div className="font-semibold text-neutral-950 dark:text-neutral-50">
                      {stats.winrate.toFixed(1)}%
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400">
                      {ROLE_LABELS[primaryRole!]} · {stats.matches}p
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
