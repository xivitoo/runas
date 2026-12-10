import type {
  BuildsDataset,
  ChampionDetailPayload,
  DDragonBundle,
  FavoritesState,
  StatShardDef,
} from '../types/lol';

export const RELOAD_COOLDOWN_MS = 60_000;

const CACHE_KEYS = {
  builds: 'xiviot_runas_builds_v1',
  ddragon: 'xiviot_runas_ddragon_v1',
  lastFetch: 'xiviot_runas_last_fetch_ms',
  favorites: 'xiviot_runas_favorites_v1',
};

export const STAT_SHARD_ROWS: StatShardDef[][] = [
  [
    {
      id: 5008,
      name: 'Fuerza adaptable',
      description: '+9 de fuerza adaptable (5,4 de DA o 9 de PH).',
      icon: 'perk-images/StatMods/StatModsAdaptiveForceIcon.png',
    },
    {
      id: 5005,
      name: 'Velocidad de ataque',
      description: '+10 % de velocidad de ataque adicional.',
      icon: 'perk-images/StatMods/StatModsAttackSpeedIcon.png',
    },
    {
      id: 5007,
      name: 'Velocidad de habilidades',
      description: '+8 de velocidad de habilidades.',
      icon: 'perk-images/StatMods/StatModsCDRScalingIcon.png',
    },
  ],
  [
    {
      id: 5008,
      name: 'Fuerza adaptable',
      description: '+9 de fuerza adaptable (5,4 de DA o 9 de PH).',
      icon: 'perk-images/StatMods/StatModsAdaptiveForceIcon.png',
    },
    {
      id: 5010,
      name: 'Velocidad de movimiento',
      description: '+2 % de velocidad de movimiento adicional.',
      icon: 'perk-images/StatMods/StatModsMovementSpeedIcon.png',
    },
    {
      id: 5001,
      name: 'Vida progresiva',
      description: '+10-180 de vida máxima (según el nivel).',
      icon: 'perk-images/StatMods/StatModsHealthScalingIcon.png',
    },
  ],
  [
    {
      id: 5011,
      name: 'Vida fija',
      description: '+65 de vida adicional desde nivel 1.',
      icon: 'perk-images/StatMods/StatModsHealthPlusIcon.png',
    },
    {
      id: 5013,
      name: 'Tenacidad y resistencia',
      description: '+10 % de tenacidad y resistencia a ralentizaciones.',
      icon: 'perk-images/StatMods/StatModsTenacityIcon.png',
    },
    {
      id: 5001,
      name: 'Vida progresiva',
      description: '+10-180 de vida máxima (según el nivel).',
      icon: 'perk-images/StatMods/StatModsHealthScalingIcon.png',
    },
  ],
];

export function resolveDataUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const clean = relativePath.startsWith('/') ? relativePath.slice(1) : relativePath;
  return `${normalizedBase}${clean}`;
}

export function getChampionIconUrl(version: string, imageFile: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${imageFile}`;
}

export function getItemIconUrl(version: string, imageFile: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/item/${imageFile}`;
}

export function getSummonerIconUrl(version: string, imageFile: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${version}/img/spell/${imageFile}`;
}

export function getRuneIconUrl(iconPath: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/img/${iconPath}`;
}

function readStorageJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeStorageJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora cuota llena sin romper la aplicación
  }
}

export function getLastFetchTimestamp(): number {
  try {
    const raw = localStorage.getItem(CACHE_KEYS.lastFetch);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getRemainingCooldownSeconds(now = Date.now()): number {
  const last = getLastFetchTimestamp();
  if (!last) return 0;
  const elapsed = now - last;
  if (elapsed >= RELOAD_COOLDOWN_MS) return 0;
  return Math.ceil((RELOAD_COOLDOWN_MS - elapsed) / 1000);
}

export function readCachedBundle(): {
  builds: BuildsDataset | null;
  ddragon: DDragonBundle | null;
} {
  return {
    builds: readStorageJson<BuildsDataset>(CACHE_KEYS.builds),
    ddragon: readStorageJson<DDragonBundle>(CACHE_KEYS.ddragon),
  };
}

async function fetchJson<T>(relativePath: string, bypassBrowserCache = false): Promise<T> {
  const url = resolveDataUrl(relativePath);
  const res = await fetch(url, {
    cache: bypassBrowserCache ? 'no-store' : 'default',
  });
  if (!res.ok) {
    throw new Error(`No se pudo cargar ${relativePath} (${res.status})`);
  }
  return (await res.json()) as T;
}

export interface LoadDataResult {
  builds: BuildsDataset;
  ddragon: DDragonBundle;
  source: 'network' | 'cache' | 'cooldown';
  cooldownSeconds: number;
}

export async function loadInitialData(): Promise<LoadDataResult> {
  const cached = readCachedBundle();
  const remaining = getRemainingCooldownSeconds();

  if (cached.builds && cached.ddragon && remaining > 0) {
    return {
      builds: cached.builds,
      ddragon: cached.ddragon,
      source: 'cache',
      cooldownSeconds: remaining,
    };
  }

  try {
    const [builds, meta, champions, items, runes, summoners] = await Promise.all([
      fetchJson<BuildsDataset>('data/builds.json'),
      fetchJson<DDragonBundle['meta']>('data/ddragon/meta.json'),
      fetchJson<DDragonBundle['champions']>('data/ddragon/champions.json'),
      fetchJson<DDragonBundle['items']>('data/ddragon/items.json'),
      fetchJson<DDragonBundle['runes']>('data/ddragon/runes.json'),
      fetchJson<DDragonBundle['summoners']>('data/ddragon/summoners.json'),
    ]);

    const ddragon: DDragonBundle = { meta, champions, items, runes, summoners };
    writeStorageJson(CACHE_KEYS.builds, builds);
    writeStorageJson(CACHE_KEYS.ddragon, ddragon);
    try {
      localStorage.setItem(CACHE_KEYS.lastFetch, String(Date.now()));
    } catch {
      // noop
    }

    return {
      builds,
      ddragon,
      source: 'network',
      cooldownSeconds: Math.ceil(RELOAD_COOLDOWN_MS / 1000),
    };
  } catch (err) {
    if (cached.builds && cached.ddragon) {
      return {
        builds: cached.builds,
        ddragon: cached.ddragon,
        source: 'cache',
        cooldownSeconds: getRemainingCooldownSeconds(),
      };
    }
    throw err;
  }
}

export async function refreshDataWithCooldown(): Promise<LoadDataResult> {
  const remaining = getRemainingCooldownSeconds();
  const cached = readCachedBundle();

  if (remaining > 0 && cached.builds && cached.ddragon) {
    return {
      builds: cached.builds,
      ddragon: cached.ddragon,
      source: 'cooldown',
      cooldownSeconds: remaining,
    };
  }

  try {
    const [builds, meta, champions, items, runes, summoners] = await Promise.all([
      fetchJson<BuildsDataset>('data/builds.json', true),
      fetchJson<DDragonBundle['meta']>('data/ddragon/meta.json', true),
      fetchJson<DDragonBundle['champions']>('data/ddragon/champions.json', true),
      fetchJson<DDragonBundle['items']>('data/ddragon/items.json', true),
      fetchJson<DDragonBundle['runes']>('data/ddragon/runes.json', true),
      fetchJson<DDragonBundle['summoners']>('data/ddragon/summoners.json', true),
    ]);

    const ddragon: DDragonBundle = { meta, champions, items, runes, summoners };
    writeStorageJson(CACHE_KEYS.builds, builds);
    writeStorageJson(CACHE_KEYS.ddragon, ddragon);
    try {
      localStorage.setItem(CACHE_KEYS.lastFetch, String(Date.now()));
    } catch {
      // noop
    }

    return {
      builds,
      ddragon,
      source: 'network',
      cooldownSeconds: Math.ceil(RELOAD_COOLDOWN_MS / 1000),
    };
  } catch (err) {
    if (cached.builds && cached.ddragon) {
      return {
        builds: cached.builds,
        ddragon: cached.ddragon,
        source: 'cache',
        cooldownSeconds: getRemainingCooldownSeconds(),
      };
    }
    throw err;
  }
}

export async function loadChampionDetail(championId: string): Promise<ChampionDetailPayload | null> {
  try {
    return await fetchJson<ChampionDetailPayload>(`data/champions/${championId}.json`);
  } catch {
    return null;
  }
}

export function loadFavorites(): FavoritesState {
  const stored = readStorageJson<FavoritesState>(CACHE_KEYS.favorites);
  if (!stored || !Array.isArray(stored.championIds)) {
    return { championIds: [], tagsByChampion: {} };
  }
  return {
    championIds: stored.championIds,
    tagsByChampion: stored.tagsByChampion || {},
  };
}

export function saveFavorites(state: FavoritesState): void {
  writeStorageJson(CACHE_KEYS.favorites, state);
}
