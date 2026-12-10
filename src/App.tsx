import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  CenterFocusIcon,
  ChampionsTabIcon,
  CompositionsTabIcon,
  DownloadIcon,
  GridSelectorIcon,
  KofiCupIcon,
  MoonIcon,
  RefreshIcon,
  StarIcon,
  SunIcon,
} from './components/Icons';
import { InstallGuideModal } from './components/InstallGuideModal';
import { KofiPrompt } from './components/KofiPrompt';
import { MainCanvas } from './components/MainCanvas';
import { QuickSelectModal } from './components/QuickSelectModal';
import { SidebarContent } from './components/SidebarContent';
import { TooltipOverlay } from './components/TooltipOverlay';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
import {
  getRemainingCooldownSeconds,
  loadChampionDetail,
  loadFavorites,
  loadInitialData,
  refreshDataWithCooldown,
  saveFavorites,
} from './services/dataService';
import {
  ROLE_LABELS,
  type BuildsDataset,
  type CanvasMode,
  type ChampionDetailPayload,
  type CompositionEntry,
  type DDragonBundle,
  type FavoritesState,
  type RoleKey,
  type SidebarTab,
  type TooltipPayload,
} from './types/lol';
import { readInitialUrlSelection, syncDynamicSeo } from './utils/seo';

type SheetSnap = 'min' | 'mid' | 'full';

const KOFI_URL = 'https://ko-fi.com/U1D02BMLEE';

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const isOnline = useOnlineStatus();
  const { canNativeInstall, isInstalled, isIOS, triggerInstall } = usePWAInstall();

  const [builds, setBuilds] = useState<BuildsDataset | null>(null);
  const [ddragon, setDdragon] = useState<DDragonBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<SidebarTab>('champions');
  const [canvasMode, setCanvasMode] = useState<CanvasMode>('runes');
  const [selectedChampionId, setSelectedChampionId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleKey | null>(null);
  const [championDetail, setChampionDetail] = useState<ChampionDetailPayload | null>(null);
  const [selectedComposition, setSelectedComposition] = useState<CompositionEntry | null>(null);

  const [favorites, setFavorites] = useState<FavoritesState>(() => loadFavorites());
  const [tooltip, setTooltip] = useState<TooltipPayload | null>(null);
  const [quickSelectOpen, setQuickSelectOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [recenterSignal, setRecenterSignal] = useState(0);

  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() =>
    getRemainingCooldownSeconds()
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [srHeading, setSrHeading] = useState(
    'Runas by XivIoT — Runas, builds y composiciones reales de League of Legends'
  );

  // Hoja inferior móvil en 3 alturas (min, mid, full) con arrastre táctil
  const [sheetSnap, setSheetSnap] = useState<SheetSnap>('min');
  const dragStartYRef = useRef<number | null>(null);

  // Carga inicial
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await loadInitialData();
        if (!active) return;
        setBuilds(res.builds);
        setDdragon(res.ddragon);
        setCooldownSeconds(getRemainingCooldownSeconds());

        const urlSel = readInitialUrlSelection();
        if (urlSel.championId && res.builds.champions[urlSel.championId]) {
          const champ = res.builds.champions[urlSel.championId];
          const availableRoles = Object.keys(champ.roles) as RoleKey[];
          const initialRole =
            urlSel.role && (champ.roles[urlSel.role] || availableRoles.length === 0)
              ? urlSel.role
              : availableRoles[0] || null;
          setSelectedChampionId(urlSel.championId);
          setSelectedRole(initialRole);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los datos de campeones y runas.'
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Temporizador de enfriamiento (1 minuto entre recargas)
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSeconds(getRemainingCooldownSeconds());
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSeconds]);

  // Auto-ocultar aviso breve
  useEffect(() => {
    if (!statusNotice) return;
    const id = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(id);
  }, [statusNotice]);

  // Cargar detalle ampliado por campeón cuando exista en public/data/champions/{id}.json
  useEffect(() => {
    if (!selectedChampionId) {
      setChampionDetail(null);
      return;
    }
    let active = true;
    loadChampionDetail(selectedChampionId).then((detail) => {
      if (active) setChampionDetail(detail);
    });
    return () => {
      active = false;
    };
  }, [selectedChampionId]);

  const selectedChampion = useMemo(() => {
    if (!builds || !selectedChampionId) return null;
    return builds.champions[selectedChampionId] || null;
  }, [builds, selectedChampionId]);

  // Sincronización SEO dinámica
  useEffect(() => {
    const h1 = syncDynamicSeo(
      selectedChampion?.name || null,
      selectedChampion?.id || null,
      selectedRole,
      builds?.patch || null
    );
    setSrHeading(h1);
  }, [selectedChampion?.id, selectedChampion?.name, selectedRole, builds?.patch]);

  const handleSelectChampion = useCallback(
    (championId: string | null, role?: RoleKey | null) => {
      setSelectedComposition(null);
      setSelectedChampionId(championId);
      if (!championId) {
        setSelectedRole(null);
        return;
      }
      const champ = builds?.champions[championId];
      const available = champ ? (Object.keys(champ.roles) as RoleKey[]) : [];
      const nextRole = role !== undefined ? role : available[0] || null;
      setSelectedRole(nextRole);
      setRecenterSignal((s) => s + 1);
      if (sheetSnap === 'min') {
        setSheetSnap('mid');
      }
    },
    [builds?.champions, sheetSnap]
  );

  const handleSelectRole = useCallback((role: RoleKey) => {
    setSelectedRole(role);
    setRecenterSignal((s) => s + 1);
  }, []);

  const handleSelectComposition = useCallback(
    (comp: CompositionEntry | null) => {
      setSelectedComposition(comp);
      setCanvasMode('compositions');
      setRecenterSignal((s) => s + 1);
      if (sheetSnap === 'full') setSheetSnap('mid');
    },
    [sheetSnap]
  );

  const handleToggleFavorite = useCallback((championId: string) => {
    setFavorites((prev) => {
      const exists = prev.championIds.includes(championId);
      const next: FavoritesState = {
        ...prev,
        championIds: exists
          ? prev.championIds.filter((id) => id !== championId)
          : [championId, ...prev.championIds],
      };
      saveFavorites(next);
      return next;
    });
  }, []);

  const handleAddTag = useCallback((championId: string, tag: string) => {
    setFavorites((prev) => {
      const current = prev.tagsByChampion[championId] || [];
      if (current.includes(tag)) return prev;
      const next: FavoritesState = {
        ...prev,
        tagsByChampion: {
          ...prev.tagsByChampion,
          [championId]: [...current, tag],
        },
      };
      saveFavorites(next);
      return next;
    });
  }, []);

  const handleRemoveTag = useCallback((championId: string, tag: string) => {
    setFavorites((prev) => {
      const current = prev.tagsByChampion[championId] || [];
      const next: FavoritesState = {
        ...prev,
        tagsByChampion: {
          ...prev.tagsByChampion,
          [championId]: current.filter((t) => t !== tag),
        },
      };
      saveFavorites(next);
      return next;
    });
  }, []);

  const handleManualRefresh = useCallback(async () => {
    try {
      const res = await refreshDataWithCooldown();
      setBuilds(res.builds);
      setDdragon(res.ddragon);
      setCooldownSeconds(res.cooldownSeconds);
      if (res.source === 'cooldown') {
        setStatusNotice(`Espera ${res.cooldownSeconds}s antes de volver a actualizar.`);
      } else if (res.source === 'network') {
        setStatusNotice('Datos actualizados correctamente.');
      } else {
        setStatusNotice('Mostrando copia local guardada.');
      }
    } catch {
      setStatusNotice('Sin conexión. Usando copia local en caché.');
    }
  }, []);

  const handleInstallClick = useCallback(async () => {
    if (canNativeInstall) {
      const outcome = await triggerInstall();
      if (outcome === 'accepted') {
        setStatusNotice('Aplicación instalada en tu dispositivo.');
        return;
      }
    }
    setInstallModalOpen(true);
  }, [canNativeInstall, triggerInstall]);

  // Cierre de hoja móvil por gesto táctil
  const handleSheetTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.touches[0].clientY;
  };

  const handleSheetTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.changedTouches[0].clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    if (dy < -40) {
      setSheetSnap((prev) => (prev === 'min' ? 'mid' : 'full'));
    } else if (dy > 40) {
      setSheetSnap((prev) => (prev === 'full' ? 'mid' : 'min'));
    }
  };

  const cycleSheetSnap = () => {
    setSheetSnap((prev) => (prev === 'min' ? 'mid' : prev === 'mid' ? 'full' : 'min'));
  };

  const sheetTranslateClass =
    sheetSnap === 'full'
      ? 'translate-y-[8dvh]'
      : sheetSnap === 'mid'
        ? 'translate-y-[44dvh]'
        : 'translate-y-[calc(100dvh-136px-env(safe-area-inset-bottom,0px))]';

  const sheetTitle = selectedChampion
    ? `${selectedChampion.name}${selectedRole ? ` · ${ROLE_LABELS[selectedRole]}` : ''}`
    : activeTab === 'compositions'
      ? 'Composiciones'
      : activeTab === 'favorites'
        ? 'Favoritos'
        : 'Campeones';

  const sheetMetric = useMemo(() => {
    if (selectedChampion && selectedRole && selectedChampion.roles[selectedRole]) {
      return `${selectedChampion.roles[selectedRole]!.winrate.toFixed(1)}%`;
    }
    if (!builds) return '';
    if (activeTab === 'compositions') return `${builds.compositions.length}`;
    if (activeTab === 'favorites') return `${favorites.championIds.length}`;
    return `${Object.keys(builds.champions).length}`;
  }, [activeTab, builds, favorites.championIds.length, selectedChampion, selectedRole]);

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-neutral-100 text-neutral-950 dark:bg-[#0f0f0f] dark:text-neutral-50">
        <div className="flex flex-col items-center gap-4 px-6 text-center">
          <img
            src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
            alt="Runas by XivIoT"
            className="mono-filter h-14 w-14 rounded-2xl border border-neutral-200 object-cover dark:border-neutral-800"
          />
          <div className="text-sm font-semibold">Cargando datos reales de League of Legends...</div>
        </div>
      </div>
    );
  }

  if (loadError || !builds || !ddragon) {
    return (
      <div className="flex h-[100dvh] w-full items-center justify-center bg-neutral-100 p-6 text-neutral-950 dark:bg-[#0f0f0f] dark:text-neutral-50">
        <div className="max-w-md rounded-2xl border border-neutral-200 bg-white p-6 text-center dark:border-neutral-800 dark:bg-[#171717]">
          <h1 className="text-base font-bold">No se pudieron cargar los datos</h1>
          <p className="mt-2 text-xs text-neutral-600 dark:text-neutral-400">
            {loadError || 'Verifica tu conexión e inténtalo de nuevo.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 min-h-[44px] rounded-xl bg-neutral-900 px-5 text-xs font-semibold text-white hover:bg-neutral-800 active:scale-[0.98] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] w-full overflow-hidden bg-neutral-100 text-neutral-950 lg:flex dark:bg-[#0f0f0f] dark:text-neutral-50">
      <h1 className="sr-only">{srHeading}</h1>

      {/* PANEL LATERAL IZQUIERDO FIJO (ESCRITORIO lg:+) */}
      <aside className="hidden border-r border-neutral-200 bg-white/95 lg:flex lg:h-full lg:w-[410px] lg:shrink-0 lg:flex-col dark:border-neutral-800 dark:bg-[#171717]/95">
        {/* Cabecera */}
        <header className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
              alt="Runas by XivIoT"
              className="mono-filter h-11 w-11 shrink-0 rounded-xl border border-neutral-200 object-cover dark:border-neutral-800"
            />
            <span className="min-w-0 truncate text-base font-bold tracking-tight">
              Runas by XivIoT
            </span>
          </div>

          <a
            href="https://xiviot.com/"
            aria-label="Volver a la Suite"
            className="flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-neutral-200 px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] whitespace-nowrap dark:border-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>Volver a la Suite</span>
          </a>
        </header>

        {/* Cuerpo central desplazable */}
        <div className="native-scroll flex-1 overflow-y-auto">
          <SidebarContent
            ddragon={ddragon}
            builds={builds}
            activeTab={activeTab}
            selectedChampion={selectedChampion}
            selectedRole={selectedRole}
            selectedComposition={selectedComposition}
            favorites={favorites}
            onSelectChampion={handleSelectChampion}
            onSelectRole={handleSelectRole}
            onSelectComposition={handleSelectComposition}
            onToggleFavorite={handleToggleFavorite}
            onAddTag={handleAddTag}
            onRemoveTag={handleRemoveTag}
            onCenterCanvas={() => setRecenterSignal((s) => s + 1)}
            onTooltipChange={setTooltip}
          />
        </div>

        {/* Barra inferior fija de 3 pestañas */}
        <nav
          aria-label="Navegación principal"
          className="grid grid-cols-3 gap-1 border-t border-neutral-200 bg-neutral-50 p-1.5 dark:border-neutral-800 dark:bg-[#0f0f0f]"
        >
          {(
            [
              ['champions', 'Campeones', ChampionsTabIcon],
              ['compositions', 'Composiciones', CompositionsTabIcon],
              ['favorites', 'Favoritos', StarIcon],
            ] as const
          ).map(([tabKey, label, Icon]) => {
            const active = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                  active
                    ? 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        {/* Pie de página permanente con Ko-fi */}
        <footer className="flex items-center justify-between border-t border-neutral-200 px-4 py-2 dark:border-neutral-800">
          <span className="truncate text-xs font-medium text-neutral-500 dark:text-neutral-400">
            Runas by XivIoT
          </span>
          <a
            href={KOFI_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-xs font-semibold text-neutral-800 transition-all duration-150 hover:bg-neutral-100 active:scale-[0.98] dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            <KofiCupIcon className="h-4 w-4" />
            <span>Donación</span>
          </a>
        </footer>
      </aside>

      {/* ÁREA PRINCIPAL DERECHA (LIENZO A PANTALLA COMPLETA + BARRA FLOTANTE) */}
      <main className="relative h-full w-full flex-1 overflow-hidden">
        <MainCanvas
          ddragon={ddragon}
          builds={builds}
          canvasMode={canvasMode}
          selectedChampion={selectedChampion}
          selectedRole={selectedRole}
          championDetail={championDetail}
          selectedComposition={selectedComposition}
          isDark={isDark}
          recenterSignal={recenterSignal}
          onTooltipChange={setTooltip}
        />

        {/* BARRA FLOTANTE SUPERIOR CENTRADA */}
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto w-full max-w-4xl px-3 pt-2.5 lg:absolute lg:px-5 lg:pt-4">
          <div className="pt-safe flex flex-col gap-2">
            {/* Fila compacta móvil (lg:hidden) */}
            <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl bg-white/92 px-3 py-1.5 shadow-md ring-1 ring-black/10 backdrop-blur-md lg:hidden dark:bg-[#171717]/92 dark:ring-white/15">
              <div className="flex min-w-0 items-center gap-2.5">
                <img
                  src={`${import.meta.env.BASE_URL}pwa-192x192.png`}
                  alt="Runas by XivIoT"
                  className="mono-filter h-8 w-8 shrink-0 rounded-lg border border-neutral-200 object-cover dark:border-neutral-800"
                />
                <span className="min-w-0 truncate text-sm font-bold tracking-tight">
                  Runas by XivIoT
                </span>
              </div>
              <a
                href="https://xiviot.com/"
                aria-label="Volver a la Suite"
                className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 active:scale-[0.98] whitespace-nowrap dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <ArrowLeftIcon className="h-4 w-4" />
                <span>Volver a la Suite</span>
              </a>
            </div>

            {/* Fila 1: Selector rápido izquierda + botones h-11 w-11 derecha */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setQuickSelectOpen(true)}
                className="pointer-events-auto flex min-h-[44px] min-w-0 items-center gap-2.5 rounded-xl bg-white/92 px-3.5 text-left text-xs font-semibold text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
              >
                <GridSelectorIcon className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {selectedChampion
                    ? `${selectedChampion.name}${selectedRole ? ` · ${ROLE_LABELS[selectedRole]}` : ''}`
                    : 'Seleccionar campeón'}
                </span>
              </button>

              <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRecenterSignal((s) => s + 1)}
                  aria-label="Centrar vista"
                  title="Centrar vista"
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
                >
                  <CenterFocusIcon className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleManualRefresh}
                  aria-label={
                    cooldownSeconds > 0
                      ? `Actualizar disponible en ${cooldownSeconds} segundos`
                      : 'Actualizar datos'
                  }
                  title={
                    cooldownSeconds > 0
                      ? `Disponible en ${cooldownSeconds}s`
                      : 'Actualizar datos'
                  }
                  className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
                >
                  <RefreshIcon className="h-4 w-4" />
                  {cooldownSeconds > 0 && (
                    <span className="font-mono-tabular absolute -bottom-1 -right-1 rounded-md bg-neutral-900 px-1 text-[9px] font-bold text-white dark:bg-white dark:text-neutral-950">
                      {cooldownSeconds}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  title={isDark ? 'Modo claro' : 'Modo oscuro'}
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
                >
                  {isDark ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
                </button>

                {!isInstalled && (
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    aria-label="Instalar aplicación PWA"
                    title="Instalar aplicación"
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
                  >
                    <DownloadIcon className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Fila 2: Selector segmentado en una línea + indicador tabular de parche y partidas */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto inline-flex items-center gap-1 rounded-2xl bg-white/92 p-1 shadow-md ring-1 ring-black/10 backdrop-blur-md dark:bg-[#171717]/92 dark:ring-white/15">
                {(
                  [
                    ['runes', 'Runas'],
                    ['compositions', 'Composiciones'],
                    ['charts', 'Gráficos'],
                  ] as const
                ).map(([mode, label]) => {
                  const active = canvasMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCanvasMode(mode)}
                      className={`min-h-[38px] whitespace-nowrap rounded-xl px-3.5 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                        active
                          ? 'bg-neutral-900 text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200'
                          : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="pointer-events-auto font-mono-tabular flex min-h-[40px] items-center gap-2 rounded-2xl bg-white/92 px-3.5 text-xs text-neutral-700 shadow-md ring-1 ring-black/10 backdrop-blur-md dark:bg-[#171717]/92 dark:text-neutral-300 dark:ring-white/15">
                <span>
                  Parche {builds.patch}
                  {builds.usedPreviousPatch && builds.dataPatch
                    ? ` (datos ${builds.dataPatch})`
                    : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>{builds.totalMatchesAnalyzed} partidas</span>
                {!isOnline && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Sin conexión</span>
                  </>
                )}
              </div>
            </div>

            {statusNotice && (
              <div className="pointer-events-auto self-end rounded-xl border border-neutral-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-neutral-800 shadow-md backdrop-blur-md dark:border-neutral-800 dark:bg-[#171717]/95 dark:text-neutral-200">
                {statusNotice}
              </div>
            )}
          </div>
        </div>

        {/* HOJA INFERIOR DESLIZABLE MÓVIL (< lg) */}
        <section
          aria-label="Panel de datos móvil"
          style={{
            transition: 'transform 240ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className={`fixed inset-x-0 top-0 bottom-[calc(64px+env(safe-area-inset-bottom,0px))] z-30 flex flex-col rounded-t-3xl border-t border-neutral-200 bg-white/95 shadow-2xl backdrop-blur-xl lg:hidden dark:border-neutral-800 dark:bg-[#171717]/95 ${sheetTranslateClass}`}
        >
          {/* Tirador táctil */}
          <div
            onTouchStart={handleSheetTouchStart}
            onTouchEnd={handleSheetTouchEnd}
            onClick={cycleSheetSnap}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') cycleSheetSnap();
            }}
            aria-label="Cambiar altura del panel"
            className="flex shrink-0 cursor-pointer flex-col items-center border-b border-neutral-200 px-4 pb-3 pt-2.5 dark:border-neutral-800"
          >
            <span className="h-1.5 w-11 rounded-full bg-neutral-300 dark:bg-neutral-700" />
            <div className="mt-2.5 flex w-full items-center justify-between gap-3">
              <span className="truncate text-sm font-bold text-neutral-950 dark:text-neutral-50">
                {sheetTitle}
              </span>
              <span className="font-mono-tabular shrink-0 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                {sheetMetric}
              </span>
            </div>
          </div>

          {/* Contenido scrollable del panel móvil + footer Ko-fi al final */}
          <div className="native-scroll flex-1 overflow-y-auto">
            <SidebarContent
              ddragon={ddragon}
              builds={builds}
              activeTab={activeTab}
              selectedChampion={selectedChampion}
              selectedRole={selectedRole}
              selectedComposition={selectedComposition}
              favorites={favorites}
              onSelectChampion={handleSelectChampion}
              onSelectRole={handleSelectRole}
              onSelectComposition={handleSelectComposition}
              onToggleFavorite={handleToggleFavorite}
              onAddTag={handleAddTag}
              onRemoveTag={handleRemoveTag}
              onCenterCanvas={() => setRecenterSignal((s) => s + 1)}
              onTooltipChange={setTooltip}
            />

            <footer className="mt-2 flex items-center justify-between border-t border-neutral-200 px-4 py-3 dark:border-neutral-800">
              <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                Runas by XivIoT
              </span>
              <a
                href={KOFI_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-xs font-semibold text-neutral-800 transition-colors hover:bg-neutral-100 active:scale-[0.98] dark:text-neutral-200 dark:hover:bg-neutral-800"
              >
                <KofiCupIcon className="h-4 w-4" />
                <span>Donación</span>
              </a>
            </footer>
          </div>
        </section>

        {/* BARRA INFERIOR FIJA MÓVIL (< lg) */}
        <nav
          aria-label="Navegación móvil"
          className="pb-safe fixed inset-x-0 bottom-0 z-40 grid h-[calc(64px+env(safe-area-inset-bottom,0px))] grid-cols-3 border-t border-neutral-200 bg-white/95 backdrop-blur-xl lg:hidden dark:border-neutral-800 dark:bg-[#171717]/95"
        >
          {(
            [
              ['champions', 'Campeones', ChampionsTabIcon],
              ['compositions', 'Composiciones', CompositionsTabIcon],
              ['favorites', 'Favoritos', StarIcon],
            ] as const
          ).map(([tabKey, label, Icon]) => {
            const active = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => {
                  setActiveTab(tabKey);
                  if (sheetSnap === 'min') setSheetSnap('mid');
                }}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors active:scale-[0.98] ${
                  active
                    ? 'font-bold text-neutral-950 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="whitespace-nowrap text-[11px] font-semibold leading-none">
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      </main>

      {/* Modales, Tooltips y Soporte Ko-fi */}
      <QuickSelectModal
        open={quickSelectOpen}
        ddragon={ddragon}
        builds={builds}
        onSelectChampion={(id, role) => handleSelectChampion(id, role)}
        onClose={() => setQuickSelectOpen(false)}
      />

      <InstallGuideModal
        open={installModalOpen}
        isIOS={isIOS}
        canNativeInstall={canNativeInstall}
        onNativeInstall={async () => {
          const res = await triggerInstall();
          if (res === 'accepted') setInstallModalOpen(false);
        }}
        onClose={() => setInstallModalOpen(false)}
      />

      <TooltipOverlay tooltip={tooltip} />
      <KofiPrompt />
    </div>
  );
}
