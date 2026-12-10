import React, { useMemo, useState } from 'react';
import {
  getChampionIconUrl,
  getItemIconUrl,
  getSummonerIconUrl,
} from '../services/dataService';
import {
  ROLE_LABELS,
  ROLE_ORDER,
  TAG_LABELS,
  type BuildsDataset,
  type ChampionEntry,
  type CompositionEntry,
  type DDragonBundle,
  type FavoritesState,
  type RoleKey,
  type SidebarTab,
  type TooltipPayload,
} from '../types/lol';
import {
  ArrowLeftIcon,
  CenterFocusIcon,
  ChevronRightIcon,
  CloseIcon,
  SearchIcon,
  StarIcon,
} from './Icons';

interface SidebarContentProps {
  ddragon: DDragonBundle;
  builds: BuildsDataset;
  activeTab: SidebarTab;
  selectedChampion: ChampionEntry | null;
  selectedRole: RoleKey | null;
  selectedComposition: CompositionEntry | null;
  favorites: FavoritesState;
  onSelectChampion: (championId: string | null, role?: RoleKey | null) => void;
  onSelectRole: (role: RoleKey) => void;
  onSelectComposition: (comp: CompositionEntry | null) => void;
  onToggleFavorite: (championId: string) => void;
  onAddTag: (championId: string, tag: string) => void;
  onRemoveTag: (championId: string, tag: string) => void;
  onCenterCanvas: () => void;
  onTooltipChange: (tooltip: TooltipPayload | null) => void;
}

export const SidebarContent: React.FC<SidebarContentProps> = ({
  ddragon,
  builds,
  activeTab,
  selectedChampion,
  selectedRole,
  selectedComposition,
  favorites,
  onSelectChampion,
  onSelectRole,
  onSelectComposition,
  onToggleFavorite,
  onAddTag,
  onRemoveTag,
  onCenterCanvas,
  onTooltipChange,
}) => {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleKey | 'ALL'>('ALL');
  const [compFilter, setCompFilter] = useState<'ALL' | CompositionEntry['type']>('ALL');
  const [newTagInput, setNewTagInput] = useState('');

  const championsList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return Object.values(builds.champions)
      .filter((c) => {
        if (roleFilter !== 'ALL' && builds.totalMatchesAnalyzed > 0) {
          if (!c.roles[roleFilter]) return false;
        }
        if (!q) return true;
        const customTags = favorites.tagsByChampion[c.id] || [];
        return (
          c.name.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.tags.some((t) => (TAG_LABELS[t] || t).toLowerCase().includes(q)) ||
          customTags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [builds.champions, builds.totalMatchesAnalyzed, favorites.tagsByChampion, roleFilter, search]);

  const favoriteChampions = useMemo(() => {
    return favorites.championIds
      .map((id) => builds.champions[id])
      .filter((c): c is ChampionEntry => Boolean(c));
  }, [builds.champions, favorites.championIds]);

  const filteredComps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return builds.compositions.filter((comp) => {
      if (compFilter !== 'ALL' && comp.type !== compFilter) return false;
      if (!q) return true;
      return (
        comp.label.toLowerCase().includes(q) ||
        comp.archetype.toLowerCase().includes(q) ||
        comp.picks.some((p) =>
          (ddragon.champions[p.championId]?.name || p.championId).toLowerCase().includes(q)
        )
      );
    });
  }, [builds.compositions, compFilter, ddragon.champions, search]);

  // Vista de detalle del campeón seleccionado
  if (selectedChampion && activeTab !== 'compositions') {
    const ddChamp = ddragon.champions[selectedChampion.id];
    const availableRoles = (Object.keys(selectedChampion.roles) as RoleKey[]).sort(
      (a, b) => (selectedChampion.roles[b]?.matches || 0) - (selectedChampion.roles[a]?.matches || 0)
    );
    const rolesToDisplay = availableRoles.length > 0 ? availableRoles : ROLE_ORDER;
    const currentRole = selectedRole || rolesToDisplay[0];
    const roleStats = selectedChampion.roles[currentRole] || null;
    const isFav = favorites.championIds.includes(selectedChampion.id);
    const localTags = favorites.tagsByChampion[selectedChampion.id] || [];

    const renderItemButton = (itemId: number, subtitle: string) => {
      const item = ddragon.items[String(itemId)];
      if (!item) return null;
      const showTip = (clientX: number, clientY: number) => {
        onTooltipChange({
          title: item.name,
          subtitle,
          goldCost: item.gold.total,
          description: item.description || item.plaintext,
          x: clientX,
          y: clientY,
        });
      };

      return (
        <button
          key={`${subtitle}-${itemId}`}
          type="button"
          onMouseEnter={(e) => showTip(e.clientX, e.clientY)}
          onMouseLeave={() => onTooltipChange(null)}
          onClick={(e) => showTip(e.clientX, e.clientY)}
          className="flex min-h-[54px] items-center gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-2 text-left transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:bg-[#0f0f0f] dark:hover:bg-neutral-800"
        >
          <img
            src={getItemIconUrl(ddragon.meta.version, item.image)}
            alt={item.name}
            referrerPolicy="no-referrer"
            className="mono-filter h-10 w-10 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-semibold text-neutral-950 dark:text-neutral-50">
              {item.name}
            </div>
            <div className="font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
              {item.gold.total > 0 ? `${item.gold.total} oro` : subtitle}
            </div>
          </div>
        </button>
      );
    };

    return (
      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              onTooltipChange(null);
              onSelectChampion(null, null);
            }}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-200 px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>Listado</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCenterCanvas}
              className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-neutral-200 px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              <CenterFocusIcon className="h-4 w-4" />
              <span>Centrar</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(selectedChampion.id)}
              aria-label={isFav ? 'Quitar de favoritos' : 'Guardar en favoritos'}
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all duration-150 active:scale-[0.98] ${
                isFav
                  ? 'border-neutral-900 bg-neutral-900 text-white dark:border-white dark:bg-white dark:text-neutral-950'
                  : 'border-neutral-200 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              <StarIcon className="h-4 w-4" filled={isFav} />
            </button>
          </div>
        </div>

        {/* Cabecera del campeón */}
        <div className="flex items-center gap-3.5 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          {ddChamp && (
            <img
              src={getChampionIconUrl(ddragon.meta.version, ddChamp.image)}
              alt={selectedChampion.name}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-2xl border border-neutral-200 object-cover dark:border-neutral-800"
            />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold leading-tight text-neutral-950 dark:text-neutral-50">
              {selectedChampion.name}
            </h2>
            <p className="truncate text-xs text-neutral-600 dark:text-neutral-400">
              {selectedChampion.title}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {selectedChampion.tags.map((t) => TAG_LABELS[t] || t).join(' · ')}
              {ddChamp?.partype ? ` · ${ddChamp.partype}` : ''}
            </p>
          </div>
        </div>

        {/* Selector de roles viables */}
        <div>
          <div className="mb-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
            Rol en la Grieta
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3">
            {rolesToDisplay.map((r) => {
              const active = r === currentRole;
              const stats = selectedChampion.roles[r];
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => onSelectRole(r)}
                  className={`min-h-[44px] rounded-xl px-2.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                    active
                      ? 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
                      : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <span>{ROLE_LABELS[r]}</span>
                  {stats && (
                    <span className="font-mono-tabular ml-1 opacity-75">
                      {stats.winrate.toFixed(0)}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Métricas reales o estado vacío estricto */}
        {roleStats ? (
          <>
            <div className="grid grid-cols-3 divide-x divide-neutral-200 rounded-2xl border border-neutral-200 bg-neutral-50 py-3 dark:divide-neutral-800 dark:border-neutral-800 dark:bg-[#0f0f0f]">
              <div className="px-3 text-center">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Victoria</div>
                <div
                  className={`font-mono-tabular mt-0.5 text-base font-bold ${
                    roleStats.winrate >= 51
                      ? 'text-neutral-950 dark:text-white'
                      : roleStats.winrate >= 48.5
                        ? 'text-neutral-800 dark:text-neutral-200'
                        : 'text-neutral-500 dark:text-neutral-400'
                  }`}
                >
                  {roleStats.winrate.toFixed(1)}%
                </div>
              </div>
              <div className="px-3 text-center">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Selección</div>
                <div className="font-mono-tabular mt-0.5 text-base font-bold text-neutral-950 dark:text-white">
                  {roleStats.pickrate.toFixed(1)}%
                </div>
              </div>
              <div className="px-3 text-center">
                <div className="text-[11px] text-neutral-500 dark:text-neutral-400">Partidas</div>
                <div className="font-mono-tabular mt-0.5 text-base font-bold text-neutral-950 dark:text-white">
                  {roleStats.matches}
                </div>
              </div>
            </div>

            {/* Hechizos de Invocador */}
            {roleStats.summonerSpells.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Hechizos de invocador
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {roleStats.summonerSpells.map((spellId) => {
                    const spell = ddragon.summoners[String(spellId)];
                    if (!spell) return null;
                    const showTip = (clientX: number, clientY: number) => {
                      onTooltipChange({
                        title: spell.name,
                        subtitle: `Enfriamiento ${spell.cooldownBurn}s`,
                        description: spell.description,
                        x: clientX,
                        y: clientY,
                      });
                    };
                    return (
                      <button
                        key={spellId}
                        type="button"
                        onMouseEnter={(e) => showTip(e.clientX, e.clientY)}
                        onMouseLeave={() => onTooltipChange(null)}
                        onClick={(e) => showTip(e.clientX, e.clientY)}
                        className="flex min-h-[50px] items-center gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-2 text-left transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:border-neutral-800 dark:bg-[#0f0f0f] dark:hover:bg-neutral-800"
                      >
                        <img
                          src={getSummonerIconUrl(ddragon.meta.version, spell.image)}
                          alt={spell.name}
                          referrerPolicy="no-referrer"
                          className="mono-filter h-9 w-9 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
                        />
                        <span className="truncate text-xs font-semibold text-neutral-950 dark:text-neutral-50">
                          {spell.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Botas */}
            {roleStats.items.boots.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Botas
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {roleStats.items.boots.map((id) => renderItemButton(id, 'Botas'))}
                </div>
              </div>
            )}

            {/* Core Build (3) */}
            {roleStats.items.core.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Objetos principales
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {roleStats.items.core.map((id, idx) =>
                    renderItemButton(id, `Principal ${idx + 1}`)
                  )}
                </div>
              </div>
            )}

            {/* Situacionales */}
            {roleStats.items.situational.length > 0 && (
              <div>
                <div className="mb-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                  Situacionales
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {roleStats.items.situational.map((id) =>
                    renderItemButton(id, 'Situacional')
                  )}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-xs leading-relaxed text-neutral-600 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-400">
            <p className="font-semibold text-neutral-900 dark:text-neutral-100">
              Sin estadísticas de partidas en {ROLE_LABELS[currentRole]}
            </p>
            <p className="mt-1">
              No se muestran cifras de victoria, objetos ni páginas fijadas porque aún no hay partidas reales procesadas para este rol en el parche {builds.patch}. Puedes explorar igualmente los 5 árboles oficiales de runas en el lienzo.
            </p>
          </div>
        )}

        {/* Etiquetas locales personalizadas */}
        <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <div className="mb-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
            Etiquetas locales
          </div>
          {localTags.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2 text-xs text-neutral-700 dark:text-neutral-300">
              {localTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onRemoveTag(selectedChampion.id, tag)}
                  className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-neutral-200 px-2.5 hover:bg-neutral-100 dark:border-neutral-800 dark:hover:bg-neutral-800"
                >
                  <span>{tag}</span>
                  <CloseIcon className="h-3 w-3" />
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newTagInput.trim();
              if (!clean) return;
              onAddTag(selectedChampion.id, clean);
              setNewTagInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={newTagInput}
              onChange={(e) => setNewTagInput(e.target.value)}
              placeholder="Ej. Blind pick, Counter..."
              maxLength={24}
              className="min-h-[44px] flex-1 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-50 dark:placeholder:text-neutral-400 dark:focus:ring-white"
            />
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-neutral-900 px-3.5 text-xs font-semibold text-white transition-all duration-150 hover:bg-neutral-800 active:scale-[0.98] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              Añadir
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Pestaña COMPOSICIONES
  if (activeTab === 'compositions') {
    return (
      <div className="flex flex-col">
        <div className="space-y-3 border-b border-neutral-200 p-4 dark:border-neutral-800">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 dark:text-neutral-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrar composición o campeón..."
              className="min-h-[46px] w-full rounded-xl border border-neutral-200 bg-neutral-50 pl-10 pr-4 text-sm text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-50 dark:placeholder:text-neutral-400 dark:focus:ring-white"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', 'Todas'],
                ['QUINTETO', 'Quintetos'],
                ['TOP_JUNGLE', 'Top + Jungla'],
                ['MID_JUNGLE', 'Mid + Jungla'],
                ['BOT_SUPP', 'Bot + Supp'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCompFilter(key)}
                className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                  compFilter === key
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredComps.length === 0 ? (
          <div className="p-6 text-center text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            No hay composiciones registradas en el conjunto de datos del parche {builds.patch}.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {filteredComps.map((comp) => {
              const active = selectedComposition?.id === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => onSelectComposition(comp)}
                  className={`flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    active
                      ? 'bg-neutral-100 dark:bg-neutral-800/80'
                      : 'hover:bg-neutral-50 dark:hover:bg-[#1f1f1f]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {comp.picks.map((p) => {
                        const cMeta = ddragon.champions[p.championId];
                        if (!cMeta) return null;
                        return (
                          <img
                            key={`${comp.id}-${p.role}`}
                            src={getChampionIconUrl(ddragon.meta.version, cMeta.image)}
                            alt={cMeta.name}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
                          />
                        );
                      })}
                    </div>
                    <div className="mt-1.5 truncate text-xs text-neutral-600 dark:text-neutral-400">
                      {comp.label} · {comp.archetype}
                    </div>
                  </div>
                  <div className="font-mono-tabular shrink-0 text-right text-xs">
                    <div className="font-bold text-neutral-950 dark:text-neutral-50">
                      {comp.winrate.toFixed(1)}%
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400">
                      {comp.matches} partidas
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Pestaña FAVORITOS
  if (activeTab === 'favorites') {
    return (
      <div className="flex flex-col">
        {favoriteChampions.length === 0 ? (
          <div className="p-6 text-center text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
            Guarda campeones con la estrella para consultar rápidamente sus builds y etiquetas locales.
          </div>
        ) : (
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {favoriteChampions.map((champ) => {
              const meta = ddragon.champions[champ.id];
              const localTags = favorites.tagsByChampion[champ.id] || [];
              const firstRole = (Object.keys(champ.roles) as RoleKey[])[0] || null;
              const stats = firstRole ? champ.roles[firstRole] : null;
              return (
                <button
                  key={champ.id}
                  type="button"
                  onClick={() => onSelectChampion(champ.id, firstRole)}
                  className="flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-neutral-50 dark:hover:bg-[#1f1f1f]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {meta && (
                      <img
                        src={getChampionIconUrl(ddragon.meta.version, meta.image)}
                        alt={champ.name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-xl border border-neutral-200 object-cover dark:border-neutral-800"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-neutral-950 dark:text-neutral-50">
                        {champ.name}
                      </div>
                      <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                        {localTags.length > 0
                          ? localTags.join(' · ')
                          : champ.tags.map((t) => TAG_LABELS[t] || t).join(' · ')}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {stats && (
                      <span className="font-mono-tabular text-xs font-semibold text-neutral-800 dark:text-neutral-200">
                        {stats.winrate.toFixed(1)}%
                      </span>
                    )}
                    <ChevronRightIcon className="h-4 w-4 text-neutral-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Pestaña CAMPEONES (principal)
  return (
    <div className="flex flex-col">
      <div className="space-y-3 border-b border-neutral-200 p-4 dark:border-neutral-800">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500 dark:text-neutral-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar campeón, clase o etiqueta..."
            className="min-h-[46px] w-full rounded-xl border border-neutral-200 bg-neutral-50 pl-10 pr-4 text-sm text-neutral-950 placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-50 dark:placeholder:text-neutral-400 dark:focus:ring-white"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
              roleFilter === 'ALL'
                ? 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
                : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            Todos
          </button>
          {ROLE_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                roleFilter === r
                  ? 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
                  : 'border border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#0f0f0f] dark:text-neutral-300 dark:hover:bg-neutral-800'
              }`}
            >
              {ROLE_LABELS[r]}
            </button>
          ))}
        </div>
      </div>

      {championsList.length === 0 ? (
        <div className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
          Ningún campeón coincide con la búsqueda actual.
        </div>
      ) : (
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {championsList.map((champ) => {
            const meta = ddragon.champions[champ.id];
            const roleKeys = Object.keys(champ.roles) as RoleKey[];
            const bestRole =
              roleFilter !== 'ALL' && champ.roles[roleFilter]
                ? roleFilter
                : roleKeys.sort(
                    (a, b) => (champ.roles[b]?.matches || 0) - (champ.roles[a]?.matches || 0)
                  )[0] || null;
            const stats = bestRole ? champ.roles[bestRole] : null;
            const isSelected = selectedChampion?.id === champ.id;

            return (
              <button
                key={champ.id}
                type="button"
                onClick={() => onSelectChampion(champ.id, bestRole)}
                className={`flex min-h-[62px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-neutral-100 dark:bg-neutral-800/75'
                    : 'hover:bg-neutral-50 dark:hover:bg-[#1f1f1f]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {meta && (
                    <img
                      src={getChampionIconUrl(ddragon.meta.version, meta.image)}
                      alt={champ.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-10 w-10 shrink-0 rounded-xl border border-neutral-200 object-cover dark:border-neutral-800"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-neutral-950 dark:text-neutral-50">
                      {champ.name}
                    </div>
                    <div className="truncate text-xs text-neutral-500 dark:text-neutral-400">
                      {roleKeys.length > 0
                        ? roleKeys.map((r) => ROLE_LABELS[r]).join(' · ')
                        : champ.tags.map((t) => TAG_LABELS[t] || t).join(' · ')}
                    </div>
                  </div>
                </div>

                {stats ? (
                  <div className="font-mono-tabular shrink-0 text-right text-xs">
                    <div
                      className={
                        stats.winrate >= 51
                          ? 'font-bold text-neutral-950 dark:text-white'
                          : 'font-semibold text-neutral-600 dark:text-neutral-300'
                      }
                    >
                      {stats.winrate.toFixed(1)}%
                    </div>
                    <div className="text-neutral-500 dark:text-neutral-400">
                      {stats.matches}p
                    </div>
                  </div>
                ) : (
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-neutral-400" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
