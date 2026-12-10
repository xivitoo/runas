export type RoleKey = 'TOP' | 'JUNGLE' | 'MIDDLE' | 'BOTTOM' | 'UTILITY';

export const ROLE_ORDER: RoleKey[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

export const ROLE_LABELS: Record<RoleKey, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungla',
  MIDDLE: 'Mid',
  BOTTOM: 'ADC',
  UTILITY: 'Support',
};

export const TAG_LABELS: Record<string, string> = {
  Fighter: 'Luchador',
  Tank: 'Tanque',
  Mage: 'Mago',
  Assassin: 'Asesino',
  Marksman: 'Tirador',
  Support: 'Soporte',
};

export interface RuneSetup {
  primaryStyle: number;
  primaryPerks: number[];
  subStyle: number;
  subPerks: number[];
  statShards: number[];
}

export interface ItemBuildSetup {
  boots: number[];
  core: number[];
  situational: number[];
}

export interface ChampionRoleStats {
  matches: number;
  wins?: number;
  winrate: number;
  pickrate: number;
  summonerSpells: number[];
  runes: RuneSetup | null;
  items: ItemBuildSetup;
}

export interface ChampionEntry {
  id: string;
  key: string;
  name: string;
  title: string;
  tags: string[];
  roles: Partial<Record<RoleKey, ChampionRoleStats>>;
}

export interface CompositionPick {
  role: RoleKey;
  championId: string;
}

export interface CompositionEntry {
  id: string;
  type: 'TOP_JUNGLE' | 'MID_JUNGLE' | 'BOT_SUPP' | 'QUINTETO';
  label: string;
  picks: CompositionPick[];
  matches: number;
  wins: number;
  winrate: number;
  archetype: string;
}

export interface BuildsDataset {
  patch: string;
  dataPatch?: string;
  usedPreviousPatch?: boolean;
  updatedAt: string;
  region?: string;
  totalMatchesAnalyzed: number;
  champions: Record<string, ChampionEntry>;
  compositions: CompositionEntry[];
}

export interface ChampionDetailPayload {
  id: string;
  roles: Partial<
    Record<
      RoleKey,
      {
        matches: number;
        wins: number;
        winrate: number;
        alternativeRunes: Array<RuneSetup & { matches: number; winrate: number }>;
        itemStats: Array<{ id: number; matches: number; wins: number; winrate: number }>;
      }
    >
  >;
  synergies: Array<{
    championId: string;
    role: RoleKey;
    matches: number;
    wins: number;
    winrate: number;
  }>;
}

export interface DDragonMeta {
  version: string;
  locale: string;
  fetchedAt: string;
}

export interface DDragonChampion {
  id: string;
  key: string;
  name: string;
  title: string;
  blurb: string;
  tags: string[];
  partype: string;
  info: {
    attack: number;
    defense: number;
    magic: number;
    difficulty: number;
  };
  image: string;
}

export interface DDragonItem {
  id: number;
  name: string;
  plaintext: string;
  description: string;
  gold: {
    base: number;
    total: number;
    sell: number;
    purchasable: boolean;
  };
  tags: string[];
  into: string[];
  from: string[];
  maps: Record<string, boolean>;
  image: string;
}

export interface DDragonRune {
  id: number;
  key: string;
  name: string;
  icon: string;
  shortDesc: string;
  longDesc: string;
}

export interface DDragonRuneTree {
  id: number;
  key: string;
  name: string;
  icon: string;
  slots: Array<{
    runes: DDragonRune[];
  }>;
}

export interface DDragonSummoner {
  id: number;
  key: string;
  name: string;
  description: string;
  cooldownBurn: string;
  modes: string[];
  image: string;
}

export interface DDragonBundle {
  meta: DDragonMeta;
  champions: Record<string, DDragonChampion>;
  items: Record<string, DDragonItem>;
  runes: DDragonRuneTree[];
  summoners: Record<string, DDragonSummoner>;
}

export interface StatShardDef {
  id: number;
  name: string;
  description: string;
  icon: string;
}

export interface TooltipPayload {
  title: string;
  subtitle?: string;
  description: string;
  goldCost?: number;
  x: number;
  y: number;
}

export type CanvasMode = 'runes' | 'compositions' | 'charts';
export type SidebarTab = 'champions' | 'compositions' | 'favorites';

export interface FavoritesState {
  championIds: string[];
  tagsByChampion: Record<string, string[]>;
}
