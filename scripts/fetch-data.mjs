#!/usr/bin/env node
/**
 * Recolector de datos reales de League of Legends (Data Dragon es_ES + Riot API Match-v5)
 * Genera archivos estáticos en public/data/ sin exponer nunca RIOT_API_KEY en el cliente.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const DDRAGON_DIR = path.join(DATA_DIR, 'ddragon');
const CHAMPIONS_DETAIL_DIR = path.join(DATA_DIR, 'champions');
const CACHE_DIR = path.join(ROOT_DIR, '.cache');
const MATCH_CACHE_PATH = path.join(CACHE_DIR, 'match-cache.json');

const RIOT_API_KEY = process.env.RIOT_API_KEY?.trim() || '';
const PLATFORM_REGION = (process.env.PLATFORM_REGION || 'euw1').trim().toLowerCase();
const REGIONAL_ROUTING = (process.env.REGIONAL_ROUTING || 'europe').trim().toLowerCase();
const REGIONS_CONFIG = (
  process.env.REGIONS || `${PLATFORM_REGION}:${REGIONAL_ROUTING},kr:asia`
)
  .split(',')
  .map((pair) => {
    const [platform, regional] = pair.trim().toLowerCase().split(':');
    return platform && regional ? { platform, regional } : null;
  })
  .filter(Boolean);
const MAX_PLAYERS = Number.parseInt(process.env.MAX_PLAYERS || '900', 10);
const MATCHES_PER_PLAYER = Number.parseInt(process.env.MATCHES_PER_PLAYER || '30', 10);
const MAX_TOTAL_MATCHES = Number.parseInt(process.env.MAX_TOTAL_MATCHES || '5000', 10);

const VALID_ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const MIN_GAME_DURATION_SECONDS = 300;

/**
 * Limpia etiquetas HTML internas de Riot Data Dragon (<stats>, <passive>, <rules>, etc.)
 */
function stripRiotHtml(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(li|p|div|tr)>/gi, '\n')
    .replace(/<li>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Cola con control estricto de Rate Limits de Riot API:
 * - 20 peticiones / 1 segundo (margen seguro: 18 / 1050ms)
 * - 100 peticiones / 2 minutos (margen seguro: 95 / 121000ms)
 * - Manejo automático de HTTP 429 leyendo Retry-After
 */
class RiotRateLimiter {
  constructor() {
    this.shortWindow = [];
    this.longWindow = [];
    this.blockedUntil = 0;
  }

  async waitForSlot() {
    while (true) {
      const now = Date.now();
      if (now < this.blockedUntil) {
        await sleep(this.blockedUntil - now + 50);
        continue;
      }

      this.shortWindow = this.shortWindow.filter((t) => now - t < 1050);
      this.longWindow = this.longWindow.filter((t) => now - t < 121_000);

      if (this.shortWindow.length >= 18) {
        const waitMs = 1050 - (now - this.shortWindow[0]) + 40;
        await sleep(Math.max(waitMs, 60));
        continue;
      }

      if (this.longWindow.length >= 95) {
        const waitMs = 121_000 - (now - this.longWindow[0]) + 100;
        console.log(`[RateLimit] Esperando ${Math.ceil(waitMs / 1000)}s para respetar 100 req/2m...`);
        await sleep(Math.max(waitMs, 250));
        continue;
      }

      const stamp = Date.now();
      this.shortWindow.push(stamp);
      this.longWindow.push(stamp);
      return;
    }
  }

  async fetchJson(url, attempt = 1) {
    await this.waitForSlot();
    const res = await fetch(url, {
      headers: {
        'X-Riot-Token': RIOT_API_KEY,
        Accept: 'application/json',
      },
    });

    if (res.status === 429) {
      const retryAfterHeader = res.headers.get('Retry-After');
      const retrySeconds = Number.parseInt(retryAfterHeader || '10', 10);
      const pauseMs = (Number.isFinite(retrySeconds) ? retrySeconds : 10) * 1000 + 500;
      console.warn(`[429] Límite alcanzado. Pausando ${Math.ceil(pauseMs / 1000)}s (intento ${attempt})...`);
      this.blockedUntil = Math.max(this.blockedUntil, Date.now() + pauseMs);
      await sleep(pauseMs);
      return this.fetchJson(url, attempt + 1);
    }

    if (res.status >= 500 && attempt < 4) {
      const backoff = attempt * 1500;
      await sleep(backoff);
      return this.fetchJson(url, attempt + 1);
    }

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} en ${url}: ${body.slice(0, 200)}`);
    }

    return res.json();
  }
}

async function fetchJsonPublic(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Error al descargar ${url}: HTTP ${res.status}`);
  }
  return res.json();
}

async function ensureDirs() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.mkdir(DDRAGON_DIR, { recursive: true });
  await fs.mkdir(CHAMPIONS_DETAIL_DIR, { recursive: true });
  await fs.mkdir(CACHE_DIR, { recursive: true });
}

async function fetchAndCacheDataDragon() {
  console.log('[DataDragon] Obteniendo última versión...');
  const versions = await fetchJsonPublic('https://ddragon.leagueoflegends.com/api/versions.json');
  const version = versions[0];
  const previousVersion = versions[1] || null;
  console.log(`[DataDragon] Versión actual: ${version}${previousVersion ? ` (anterior: ${previousVersion})` : ''}`);

  const base = `https://ddragon.leagueoflegends.com/cdn/${version}/data/es_ES`;
  const [championRaw, itemRaw, runesRaw, summonerRaw] = await Promise.all([
    fetchJsonPublic(`${base}/champion.json`),
    fetchJsonPublic(`${base}/item.json`),
    fetchJsonPublic(`${base}/runesReforged.json`),
    fetchJsonPublic(`${base}/summoner.json`),
  ]);

  const champions = {};
  for (const [id, c] of Object.entries(championRaw.data || {})) {
    champions[id] = {
      id: c.id,
      key: String(c.key),
      name: c.name,
      title: c.title,
      blurb: stripRiotHtml(c.blurb),
      tags: Array.isArray(c.tags) ? c.tags : [],
      partype: c.partype || '',
      info: c.info || { attack: 0, defense: 0, magic: 0, difficulty: 0 },
      image: c.image?.full || `${c.id}.png`,
    };
  }

  const items = {};
  for (const [itemId, item] of Object.entries(itemRaw.data || {})) {
    items[itemId] = {
      id: Number.parseInt(itemId, 10),
      name: item.name,
      plaintext: stripRiotHtml(item.plaintext || ''),
      description: stripRiotHtml(item.description || ''),
      gold: {
        base: item.gold?.base ?? 0,
        total: item.gold?.total ?? 0,
        sell: item.gold?.sell ?? 0,
        purchasable: Boolean(item.gold?.purchasable),
      },
      tags: Array.isArray(item.tags) ? item.tags : [],
      into: Array.isArray(item.into) ? item.into : [],
      from: Array.isArray(item.from) ? item.from : [],
      maps: item.maps || {},
      image: item.image?.full || `${itemId}.png`,
    };
  }

  const runes = (Array.isArray(runesRaw) ? runesRaw : []).map((tree) => ({
    id: tree.id,
    key: tree.key,
    name: tree.name,
    icon: tree.icon,
    slots: (tree.slots || []).map((slot) => ({
      runes: (slot.runes || []).map((r) => ({
        id: r.id,
        key: r.key,
        name: r.name,
        icon: r.icon,
        shortDesc: stripRiotHtml(r.shortDesc || ''),
        longDesc: stripRiotHtml(r.longDesc || ''),
      })),
    })),
  }));

  const summoners = {};
  for (const s of Object.values(summonerRaw.data || {})) {
    const numericId = Number.parseInt(String(s.key), 10);
    if (!Number.isFinite(numericId)) continue;
    summoners[String(numericId)] = {
      id: numericId,
      key: s.id,
      name: s.name,
      description: stripRiotHtml(s.description || ''),
      cooldownBurn: s.cooldownBurn || '',
      modes: Array.isArray(s.modes) ? s.modes : [],
      image: s.image?.full || `${s.id}.png`,
    };
  }

  const meta = {
    version,
    locale: 'es_ES',
    fetchedAt: new Date().toISOString(),
  };

  await Promise.all([
    fs.writeFile(path.join(DDRAGON_DIR, 'meta.json'), JSON.stringify(meta, null, 2)),
    fs.writeFile(path.join(DDRAGON_DIR, 'champions.json'), JSON.stringify(champions)),
    fs.writeFile(path.join(DDRAGON_DIR, 'items.json'), JSON.stringify(items)),
    fs.writeFile(path.join(DDRAGON_DIR, 'runes.json'), JSON.stringify(runes)),
    fs.writeFile(path.join(DDRAGON_DIR, 'summoners.json'), JSON.stringify(summoners)),
  ]);

  console.log(
    `[DataDragon] Cacheado: ${Object.keys(champions).length} campeones, ${Object.keys(items).length} objetos, ${runes.length} árboles de runas, ${Object.keys(summoners).length} hechizos.`
  );

  return { version, previousVersion, champions, items, runes, summoners };
}

function isBootsItem(item) {
  return Boolean(item && Array.isArray(item.tags) && item.tags.includes('Boots'));
}

function isCompleteItem(item) {
  if (!item || !item.gold?.purchasable) return false;
  if (isBootsItem(item)) return false;
  const tags = item.tags || [];
  if (tags.includes('Consumable') || tags.includes('Trinket')) return false;
  if (tags.includes('GoldPer') && item.gold.total < 1000) return false;
  const isFinal = !item.into || item.into.length === 0;
  return item.gold.total >= 2000 || (isFinal && item.gold.total >= 1200);
}

function deriveArchetype(championIds, ddragonChampions) {
  const tagCounts = new Map();
  for (const cid of championIds) {
    const champ = ddragonChampions[cid];
    if (!champ) continue;
    for (const tag of champ.tags || []) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }
  const sorted = [...tagCounts.entries()].sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) return 'Equilibrada';

  const topTag = sorted[0][0];
  const secondTag = sorted[1]?.[0];

  if (topTag === 'Tank' || (topTag === 'Fighter' && secondTag === 'Tank')) {
    return 'Iniciación y Luchadores';
  }
  if (topTag === 'Mage' && secondTag === 'Marksman') {
    return 'Asedio y Daño Mixto';
  }
  if (topTag === 'Assassin') {
    return 'Pick y Movilidad';
  }
  if (topTag === 'Support' || secondTag === 'Support') {
    return 'Protección y Utilidad';
  }
  if (topTag === 'Marksman') {
    return 'Escalado de Tirador';
  }
  if (topTag === 'Mage') {
    return 'Control de Área';
  }
  if (topTag === 'Fighter') {
    return 'Escaramuza y Duelo';
  }
  return 'Composición Estándar';
}

function scoreOption(wins, matches) {
  // Equilibrio real entre frecuencia y tasa de victoria (Wilson lower-bound light)
  if (matches === 0) return -1;
  const wr = wins / matches;
  return matches * (0.45 + wr * 0.85);
}

const MIN_CURRENT_PATCH_MATCHES = Number.parseInt(process.env.MIN_CURRENT_PATCH_MATCHES || '1500', 10);

function extractCompactMatch(match, patchPrefix) {
  const info = match.info;
  const matchId = match.metadata?.matchId || `${info.platformId || ''}_${info.gameId || ''}`;
  const participants = (info.participants || []).map((p) => {
    const styles = p.perks?.styles || [];
    const primary = styles[0];
    const secondary = styles[1];
    const statPerks = p.perks?.statPerks;
    const runes =
      primary?.style &&
      Array.isArray(primary.selections) &&
      primary.selections.length >= 4 &&
      secondary?.style &&
      Array.isArray(secondary.selections) &&
      secondary.selections.length >= 2 &&
      statPerks
        ? {
            primaryStyle: primary.style,
            primaryPerks: primary.selections.slice(0, 4).map((s) => s.perk),
            subStyle: secondary.style,
            subPerks: secondary.selections.slice(0, 2).map((s) => s.perk),
            statShards: [statPerks.offense, statPerks.flex, statPerks.defense].filter(Boolean),
          }
        : null;

    return {
      championId: p.championId,
      championName: p.championName,
      teamId: p.teamId,
      win: Boolean(p.win),
      teamPosition: p.teamPosition,
      summoner1Id: p.summoner1Id,
      summoner2Id: p.summoner2Id,
      items: [p.item0, p.item1, p.item2, p.item3, p.item4, p.item5].filter(
        (id) => typeof id === 'number' && id > 0
      ),
      runes: runes && runes.statShards.length === 3 ? runes : null,
    };
  });

  return {
    matchId,
    patchPrefix,
    gameCreation: info.gameCreation || 0,
    participants,
  };
}

async function loadPrunedMatchCache(currentPatchPrefix, previousPatchPrefix) {
  const cacheMap = new Map();
  let totalLoaded = 0;
  let prunedOld = 0;

  try {
    const raw = await fs.readFile(MATCH_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.matches) ? parsed.matches : [];
    totalLoaded = list.length;

    for (const m of list) {
      if (!m?.matchId || !m?.patchPrefix || !Array.isArray(m.participants)) continue;
      const keep =
        m.patchPrefix === currentPatchPrefix ||
        (previousPatchPrefix && m.patchPrefix === previousPatchPrefix);
      if (keep) {
        cacheMap.set(m.matchId, m);
      } else {
        prunedOld += 1;
      }
    }
  } catch {
    // Sin caché previa todavía
  }

  if (totalLoaded > 0) {
    console.log(
      `[Caché] Cargadas ${cacheMap.size} partidas vigentes (${currentPatchPrefix}${
        previousPatchPrefix ? ` / ${previousPatchPrefix}` : ''
      }). Eliminadas ${prunedOld} partidas de parches antiguos.`
    );
  }

  return cacheMap;
}

async function saveMatchCache(cacheMap, currentPatchPrefix, previousPatchPrefix) {
  const all = [...cacheMap.values()];
  const current = all
    .filter((m) => m.patchPrefix === currentPatchPrefix)
    .sort((a, b) => (b.gameCreation || 0) - (a.gameCreation || 0));
  const previous = previousPatchPrefix
    ? all
        .filter((m) => m.patchPrefix === previousPatchPrefix)
        .sort((a, b) => (b.gameCreation || 0) - (a.gameCreation || 0))
    : [];

  // Conservar como máximo MAX_TOTAL_MATCHES partidas priorizando parche actual y luego el anterior
  const retainedCurrent = current.slice(0, MAX_TOTAL_MATCHES);
  const remainingSlots = Math.max(0, MAX_TOTAL_MATCHES - retainedCurrent.length);
  const retainedPrevious = previous.slice(0, remainingSlots);
  const retained = [...retainedCurrent, ...retainedPrevious];

  await fs.writeFile(
    MATCH_CACHE_PATH,
    JSON.stringify({
      updatedAt: new Date().toISOString(),
      patches: [currentPatchPrefix, previousPatchPrefix].filter(Boolean),
      matches: retained,
    })
  );

  return { currentMatches: retainedCurrent, previousMatches: retainedPrevious };
}

async function fetchLeagueEntries(limiter, platformBase, endpoint, label, limit) {
  try {
    console.log(`[RiotAPI] Obteniendo ${label}...`);
    const data = await limiter.fetchJson(`${platformBase}${endpoint}`);
    const entries = Array.isArray(data?.entries) ? [...data.entries] : [];
    entries.sort((a, b) => (b.leaguePoints || 0) - (a.leaguePoints || 0));
    return typeof limit === 'number' ? entries.slice(0, limit) : entries;
  } catch (err) {
    console.warn(`[RiotAPI] No se pudo obtener ${label}:`, err.message);
    return [];
  }
}

async function collectRiotMatches(limiter, currentVersion, previousVersion) {
  const currentPatchPrefix = currentVersion.split('.').slice(0, 2).join('.');
  const previousPatchPrefix = previousVersion
    ? previousVersion.split('.').slice(0, 2).join('.')
    : null;

  const cacheMap = await loadPrunedMatchCache(currentPatchPrefix, previousPatchPrefix);
  let existingCurrentCount = 0;
  for (const m of cacheMap.values()) {
    if (m.patchPrefix === currentPatchPrefix) existingCurrentCount += 1;
  }

  if (existingCurrentCount >= MIN_CURRENT_PATCH_MATCHES) {
    console.log(
      `[Caché] Ya existen ${existingCurrentCount} partidas del parche actual (${currentPatchPrefix}). Buscando únicamente partidas nuevas recientes...`
    );
  }

  const regions = REGIONS_CONFIG.length > 0 ? REGIONS_CONFIG : [{ platform: 'euw1', regional: 'europe' }];
  const playersPerRegion = Math.max(50, Math.ceil(MAX_PLAYERS / regions.length));

  const playerTargets = []; // { puuid, regionalBase }
  const seenPuuids = new Set();

  for (const { platform, regional } of regions) {
    const platformBase = `https://${platform}.api.riotgames.com`;
    const regionalBase = `https://${regional}.api.riotgames.com`;

    // Combinar Challenger + Grandmaster + Master SoloQ + Challenger Flex Competitiva
    const challengerSolo = await fetchLeagueEntries(
      limiter,
      platformBase,
      '/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5',
      `Challenger SoloQ (${platform.toUpperCase()})`,
      Math.ceil(playersPerRegion * 0.35)
    );
    const grandmasterSolo = await fetchLeagueEntries(
      limiter,
      platformBase,
      '/lol/league/v4/grandmasterleagues/by-queue/RANKED_SOLO_5x5',
      `Grandmaster SoloQ (${platform.toUpperCase()})`,
      Math.ceil(playersPerRegion * 0.25)
    );
    const masterSolo = await fetchLeagueEntries(
      limiter,
      platformBase,
      '/lol/league/v4/masterleagues/by-queue/RANKED_SOLO_5x5',
      `Master SoloQ (${platform.toUpperCase()})`,
      Math.ceil(playersPerRegion * 0.25)
    );
    const challengerFlex = await fetchLeagueEntries(
      limiter,
      platformBase,
      '/lol/league/v4/challengerleagues/by-queue/RANKED_FLEX_SR',
      `Challenger Flex Competitiva (${platform.toUpperCase()})`,
      Math.ceil(playersPerRegion * 0.15)
    );

    const combinedEntries = [
      ...challengerSolo,
      ...grandmasterSolo,
      ...masterSolo,
      ...challengerFlex,
    ];

    const regionPlayers = [];
    for (const entry of combinedEntries) {
      let puuid = entry.puuid || null;
      if (!puuid && entry.summonerId) {
        try {
          const sum = await limiter.fetchJson(
            `${platformBase}/lol/summoner/v4/summoners/${entry.summonerId}`
          );
          puuid = sum?.puuid || null;
        } catch (err) {
          console.warn('[RiotAPI] Error resolviendo PUUID:', err.message);
        }
      }
      if (puuid && !seenPuuids.has(puuid)) {
        seenPuuids.add(puuid);
        regionPlayers.push({ puuid, regionalBase });
      }
    }

    console.log(
      `[RiotAPI] ${regionPlayers.length} jugadores únicos añadidos desde ${platform.toUpperCase()} (Challenger/GM/Master/Flex).`
    );
    playerTargets.push(regionPlayers);
  }

  // Intercalar jugadores entre regiones para balancear EUW1 y KR desde el primer bloque
  const interleavedPlayers = [];
  let pIdx = 0;
  while (interleavedPlayers.length < MAX_PLAYERS) {
    let added = false;
    for (const regList of playerTargets) {
      if (pIdx < regList.length) {
        interleavedPlayers.push(regList[pIdx]);
        added = true;
        if (interleavedPlayers.length >= MAX_PLAYERS) break;
      }
    }
    if (!added) break;
    pIdx += 1;
  }

  console.log(
    `[RiotAPI] ${interleavedPlayers.length} jugadores totales seleccionados. Obteniendo historiales competitivos...`
  );

  const remainingCapacity = Math.max(500, MAX_TOTAL_MATCHES - existingCurrentCount);
  const perPlayerLists = [];
  const discoveredSet = new Set();

  for (const target of interleavedPlayers) {
    if (discoveredSet.size >= remainingCapacity * 1.5) break;
    try {
      const ids = await limiter.fetchJson(
        `${target.regionalBase}/lol/match/v5/matches/by-puuid/${encodeURIComponent(
          target.puuid
        )}/ids?type=ranked&start=0&count=${MATCHES_PER_PLAYER}`
      );
      if (Array.isArray(ids) && ids.length > 0) {
        const fresh = [];
        for (const id of ids) {
          if (!cacheMap.has(id) && !discoveredSet.has(id)) {
            discoveredSet.add(id);
            fresh.push({ matchId: id, regionalBase: target.regionalBase });
          }
        }
        if (fresh.length > 0) {
          perPlayerLists.push(fresh);
        }
      }
    } catch (err) {
      console.warn(`[RiotAPI] Error obteniendo partidas para PUUID:`, err.message);
    }
  }

  // Intercalar (round-robin) para mezclar las partidas más recientes entre todas las regiones y ligas
  const newMatchQueue = [];
  let round = 0;
  while (newMatchQueue.length < MAX_TOTAL_MATCHES) {
    let pushedInRound = false;
    for (const list of perPlayerLists) {
      if (round < list.length) {
        newMatchQueue.push(list[round]);
        pushedInRound = true;
        if (newMatchQueue.length >= MAX_TOTAL_MATCHES) break;
      }
    }
    if (!pushedInRound) break;
    round += 1;
  }

  console.log(
    `[RiotAPI] ${cacheMap.size} partidas ya guardadas en caché (se omiten). Descargando ${newMatchQueue.length} partidas nuevas...`
  );

  let newCurrentAdded = 0;
  let newPreviousAdded = 0;

  for (let i = 0; i < newMatchQueue.length; i++) {
    if (existingCurrentCount + newCurrentAdded >= MAX_TOTAL_MATCHES) {
      console.log(
        `[RiotAPI] Alcanzado tope de ${MAX_TOTAL_MATCHES} partidas del parche actual (${currentPatchPrefix}).`
      );
      break;
    }

    const { matchId, regionalBase } = newMatchQueue[i];
    try {
      const match = await limiter.fetchJson(`${regionalBase}/lol/match/v5/matches/${matchId}`);
      const info = match?.info;
      if (!info) continue;
      if ((info.gameDuration || 0) < MIN_GAME_DURATION_SECONDS) continue;

      const participants = Array.isArray(info.participants) ? info.participants : [];
      if (participants.length !== 10) continue;

      const gamePatchPrefix = String(info.gameVersion || '')
        .split('.')
        .slice(0, 2)
        .join('.');

      if (gamePatchPrefix === currentPatchPrefix) {
        cacheMap.set(matchId, extractCompactMatch(match, currentPatchPrefix));
        newCurrentAdded += 1;
      } else if (previousPatchPrefix && gamePatchPrefix === previousPatchPrefix) {
        cacheMap.set(matchId, extractCompactMatch(match, previousPatchPrefix));
        newPreviousAdded += 1;
      }
    } catch (err) {
      console.warn(`[RiotAPI] Error en partida ${matchId}:`, err.message);
    }

    if ((i + 1) % 25 === 0) {
      console.log(
        `[RiotAPI] Progreso nuevas: ${i + 1}/${newMatchQueue.length} (+${newCurrentAdded} actual, +${newPreviousAdded} anterior)`
      );
    }

    if ((i + 1) % 250 === 0) {
      await saveMatchCache(cacheMap, currentPatchPrefix, previousPatchPrefix);
    }
  }

  const { currentMatches, previousMatches } = await saveMatchCache(
    cacheMap,
    currentPatchPrefix,
    previousPatchPrefix
  );

  if (currentMatches.length >= MIN_CURRENT_PATCH_MATCHES) {
    return {
      matches: currentMatches,
      dataPatch: currentVersion,
      usedPreviousPatch: false,
    };
  }

  if (currentMatches.length > 0 && previousMatches.length > 0) {
    const combined = [...currentMatches, ...previousMatches];
    console.log(
      `[Combinación Parches] Parche actual (${currentPatchPrefix}) tiene ${currentMatches.length} partidas (< ${MIN_CURRENT_PATCH_MATCHES}). Combinando con ${previousMatches.length} partidas del parche anterior (${previousPatchPrefix}) -> ${combined.length} totales.`
    );
    return {
      matches: combined,
      dataPatch: `${previousVersion} + ${currentVersion}`,
      usedPreviousPatch: true,
    };
  }

  if (previousMatches.length > 0) {
    console.log(
      `[Fallback Parche] Parche actual (${currentPatchPrefix}) tiene 0 partidas. Usando ${previousMatches.length} partidas del parche anterior (${previousPatchPrefix}).`
    );
    return {
      matches: previousMatches,
      dataPatch: previousVersion,
      usedPreviousPatch: true,
    };
  }

  return {
    matches: currentMatches,
    dataPatch: currentVersion,
    usedPreviousPatch: false,
  };
}

function aggregateMatches(matches, ddragon) {
  const champByKey = new Map();
  for (const c of Object.values(ddragon.champions)) {
    champByKey.set(String(c.key), c);
  }

  // Estructuras de agregación
  const roleStats = new Map(); // `${champId}::${role}` -> bucket
  const compStats = new Map(); // `TYPE::c1,c2...` -> bucket
  const champSynergies = new Map(); // champId -> Map(partnerId::partnerRole -> { matches, wins })

  let totalMatchesAnalyzed = 0;

  for (const match of matches) {
    const participants = match.participants || [];
    totalMatchesAnalyzed += 1;

    const teams = new Map();

    for (const p of participants) {
      const role = p.teamPosition;
      if (!VALID_ROLES.includes(role)) continue;

      const champObj = champByKey.get(String(p.championId)) || ddragon.champions[p.championName];
      if (!champObj) continue;

      const champId = champObj.id;
      const win = Boolean(p.win);

      // Equipo para composiciones
      if (!teams.has(p.teamId)) teams.set(p.teamId, []);
      teams.get(p.teamId).push({ champId, role, win });

      const key = `${champId}::${role}`;
      if (!roleStats.has(key)) {
        roleStats.set(key, {
          champId,
          role,
          matches: 0,
          wins: 0,
          runePages: new Map(),
          spells: new Map(),
          boots: new Map(),
          items: new Map(),
        });
      }
      const bucket = roleStats.get(key);
      bucket.matches += 1;
      if (win) bucket.wins += 1;

      // Runas
      if (p.runes) {
        const runeSig = JSON.stringify(p.runes);
        const cur = bucket.runePages.get(runeSig) || { matches: 0, wins: 0 };
        cur.matches += 1;
        if (win) cur.wins += 1;
        bucket.runePages.set(runeSig, cur);
      }

      // Hechizos de invocador
      if (p.summoner1Id && p.summoner2Id) {
        const pair = [p.summoner1Id, p.summoner2Id].sort((a, b) => a - b);
        const spellKey = pair.join('-');
        const cur = bucket.spells.get(spellKey) || { pair, matches: 0, wins: 0 };
        cur.matches += 1;
        if (win) cur.wins += 1;
        bucket.spells.set(spellKey, cur);
      }

      // Objetos (items 0..5 ya filtrados en extractCompactMatch)
      const seenItemsInMatch = new Set();
      for (const itemId of p.items || []) {
        if (!itemId || itemId <= 0 || seenItemsInMatch.has(itemId)) continue;
        seenItemsInMatch.add(itemId);

        const itemMeta = ddragon.items[String(itemId)];
        if (!itemMeta) continue;

        if (isBootsItem(itemMeta)) {
          const cur = bucket.boots.get(itemId) || { id: itemId, matches: 0, wins: 0 };
          cur.matches += 1;
          if (win) cur.wins += 1;
          bucket.boots.set(itemId, cur);
        } else if (isCompleteItem(itemMeta)) {
          const cur = bucket.items.get(itemId) || { id: itemId, matches: 0, wins: 0 };
          cur.matches += 1;
          if (win) cur.wins += 1;
          bucket.items.set(itemId, cur);
        }
      }
    }

    // Sinergias reales de equipo y composiciones
    for (const members of teams.values()) {
      const byRole = new Map();
      for (const m of members) {
        byRole.set(m.role, m);
      }
      const teamWin = members[0]?.win ?? false;

      // Sinergias individuales por campeón compañero
      for (const a of members) {
        if (!champSynergies.has(a.champId)) champSynergies.set(a.champId, new Map());
        const mapA = champSynergies.get(a.champId);
        for (const b of members) {
          if (a.champId === b.champId) continue;
          const synKey = `${b.champId}::${b.role}`;
          const cur = mapA.get(synKey) || {
            championId: b.champId,
            role: b.role,
            matches: 0,
            wins: 0,
          };
          cur.matches += 1;
          if (teamWin) cur.wins += 1;
          mapA.set(synKey, cur);
        }
      }

      // Dúos / Tríos / Quintetos reales
      const comboDefs = [
        { type: 'TOP_JUNGLE', label: 'Top + Jungla', roles: ['TOP', 'JUNGLE'] },
        { type: 'MID_JUNGLE', label: 'Mid + Jungla', roles: ['JUNGLE', 'MIDDLE'] },
        { type: 'BOT_SUPP', label: 'Bot + Support', roles: ['BOTTOM', 'UTILITY'] },
        {
          type: 'QUINTETO',
          label: 'Quinteto Completo',
          roles: ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'],
        },
      ];

      for (const def of comboDefs) {
        if (!def.roles.every((r) => byRole.has(r))) continue;
        const picks = def.roles.map((r) => ({ role: r, championId: byRole.get(r).champId }));
        const sig = `${def.type}::${picks.map((x) => `${x.role}:${x.championId}`).join('|')}`;
        const cur = compStats.get(sig) || {
          id: sig,
          type: def.type,
          label: def.label,
          picks,
          matches: 0,
          wins: 0,
        };
        cur.matches += 1;
        if (teamWin) cur.wins += 1;
        compStats.set(sig, cur);
      }
    }
  }

  // Construir salida de campeones
  const championsOut = {};
  for (const c of Object.values(ddragon.champions)) {
    championsOut[c.id] = {
      id: c.id,
      key: c.key,
      name: c.name,
      title: c.title,
      tags: c.tags,
      roles: {},
    };
  }

  const championDetailPayloads = {};

  for (const bucket of roleStats.values()) {
    if (bucket.matches === 0) continue;
    const champOut = championsOut[bucket.champId];
    if (!champOut) continue;

    // Runas ordenadas
    const sortedRunes = [...bucket.runePages.entries()]
      .map(([sig, s]) => ({
        ...JSON.parse(sig),
        matches: s.matches,
        wins: s.wins,
        winrate: Number(((s.wins / s.matches) * 100).toFixed(1)),
        score: scoreOption(s.wins, s.matches),
      }))
      .sort((a, b) => b.score - a.score);

    const bestRunes = sortedRunes[0] || null;

    // Hechizos ordenados
    const sortedSpells = [...bucket.spells.values()].sort(
      (a, b) => scoreOption(b.wins, b.matches) - scoreOption(a.wins, a.matches)
    );
    const bestSpells = sortedSpells[0]?.pair || [];

    // Botas ordenadas
    const sortedBoots = [...bucket.boots.values()]
      .sort((a, b) => scoreOption(b.wins, b.matches) - scoreOption(a.wins, a.matches))
      .slice(0, 2)
      .map((x) => x.id);

    // Objetos completos ordenados
    const sortedItems = [...bucket.items.values()].sort(
      (a, b) => scoreOption(b.wins, b.matches) - scoreOption(a.wins, a.matches)
    );
    const core = sortedItems.slice(0, 3).map((x) => x.id);
    const situational = sortedItems
      .slice(3, 6)
      .map((x) => x.id)
      .filter((id) => !core.includes(id));

    champOut.roles[bucket.role] = {
      matches: bucket.matches,
      wins: bucket.wins,
      winrate: Number(((bucket.wins / bucket.matches) * 100).toFixed(1)),
      pickrate:
        totalMatchesAnalyzed > 0
          ? Number(((bucket.matches / totalMatchesAnalyzed) * 100).toFixed(1))
          : 0,
      summonerSpells: bestSpells,
      runes: bestRunes
        ? {
            primaryStyle: bestRunes.primaryStyle,
            primaryPerks: bestRunes.primaryPerks,
            subStyle: bestRunes.subStyle,
            subPerks: bestRunes.subPerks,
            statShards: bestRunes.statShards,
          }
        : null,
      items: {
        boots: sortedBoots,
        core,
        situational,
      },
    };

    if (!championDetailPayloads[bucket.champId]) {
      championDetailPayloads[bucket.champId] = {
        id: bucket.champId,
        roles: {},
        synergies: [],
      };
    }

    championDetailPayloads[bucket.champId].roles[bucket.role] = {
      matches: bucket.matches,
      wins: bucket.wins,
      winrate: Number(((bucket.wins / bucket.matches) * 100).toFixed(1)),
      alternativeRunes: sortedRunes.slice(0, 3).map((r) => ({
        primaryStyle: r.primaryStyle,
        primaryPerks: r.primaryPerks,
        subStyle: r.subStyle,
        subPerks: r.subPerks,
        statShards: r.statShards,
        matches: r.matches,
        winrate: r.winrate,
      })),
      itemStats: sortedItems.slice(0, 10).map((it) => ({
        id: it.id,
        matches: it.matches,
        wins: it.wins,
        winrate: Number(((it.wins / it.matches) * 100).toFixed(1)),
      })),
    };
  }

  for (const [champId, synMap] of champSynergies.entries()) {
    if (!championDetailPayloads[champId]) continue;
    championDetailPayloads[champId].synergies = [...synMap.values()]
      .filter((s) => s.matches >= 2)
      .map((s) => ({
        ...s,
        winrate: Number(((s.wins / s.matches) * 100).toFixed(1)),
      }))
      .sort((a, b) => scoreOption(b.wins, b.matches) - scoreOption(a.wins, a.matches))
      .slice(0, 12);
  }

  // Composiciones globales reales
  const compositions = [...compStats.values()]
    .filter((c) => (c.type === 'QUINTETO' ? c.matches >= 1 : c.matches >= 2))
    .map((c) => ({
      id: c.id,
      type: c.type,
      label: c.label,
      picks: c.picks,
      matches: c.matches,
      wins: c.wins,
      winrate: Number(((c.wins / c.matches) * 100).toFixed(1)),
      archetype: deriveArchetype(
        c.picks.map((p) => p.championId),
        ddragon.champions
      ),
    }))
    .sort((a, b) => scoreOption(b.wins, b.matches) - scoreOption(a.wins, a.matches))
    .slice(0, 60);

  return {
    builds: {
      patch: ddragon.version,
      updatedAt: new Date().toISOString(),
      region: REGIONS_CONFIG.map((r) => r.platform.toUpperCase()).join(' · ') || PLATFORM_REGION.toUpperCase(),
      totalMatchesAnalyzed,
      champions: championsOut,
      compositions,
    },
    championDetails: championDetailPayloads,
  };
}

async function main() {
  await ensureDirs();
  const ddragon = await fetchAndCacheDataDragon();

  if (!RIOT_API_KEY) {
    console.warn(
      '[Aviso] RIOT_API_KEY no definida. Se actualizaron únicamente los catálogos oficiales de Data Dragon (es_ES) sin inventar estadísticas.'
    );
    const buildsPath = path.join(DATA_DIR, 'builds.json');
    let existing = null;
    try {
      const raw = await fs.readFile(buildsPath, 'utf8');
      existing = JSON.parse(raw);
    } catch {
      existing = null;
    }

    if (existing && existing.totalMatchesAnalyzed > 0) {
      console.log('[Info] Conservando builds.json real previo.');
      return;
    }

    const emptyRealChampions = {};
    for (const c of Object.values(ddragon.champions)) {
      emptyRealChampions[c.id] = {
        id: c.id,
        key: c.key,
        name: c.name,
        title: c.title,
        tags: c.tags,
        roles: {},
      };
    }

    const baseline = {
      patch: ddragon.version,
      dataPatch: ddragon.version,
      usedPreviousPatch: false,
      updatedAt: new Date().toISOString(),
      region: PLATFORM_REGION.toUpperCase(),
      totalMatchesAnalyzed: 0,
      champions: emptyRealChampions,
      compositions: [],
    };
    await fs.writeFile(buildsPath, JSON.stringify(baseline));
    console.log('[OK] Generado builds.json limpio con catálogo real de Data Dragon (0 partidas procesadas).');
    return;
  }

  const limiter = new RiotRateLimiter();
  const { matches: validMatches, dataPatch, usedPreviousPatch } = await collectRiotMatches(
    limiter,
    ddragon.version,
    ddragon.previousVersion
  );
  console.log(`[Agregador] Procesando ${validMatches.length} partidas válidas (datos parche ${dataPatch})...`);

  const { builds, championDetails } = aggregateMatches(validMatches, ddragon);
  builds.dataPatch = dataPatch;
  builds.usedPreviousPatch = usedPreviousPatch;

  // Limpiar archivos antiguos de detalle de campeones antes de exportar los nuevos
  await fs.rm(CHAMPIONS_DETAIL_DIR, { recursive: true, force: true });
  await fs.mkdir(CHAMPIONS_DETAIL_DIR, { recursive: true });

  await fs.writeFile(path.join(DATA_DIR, 'builds.json'), JSON.stringify(builds));
  await Promise.all(
    Object.entries(championDetails).map(([id, payload]) =>
      fs.writeFile(path.join(CHAMPIONS_DETAIL_DIR, `${id}.json`), JSON.stringify(payload))
    )
  );

  console.log(
    `[OK] Exportado builds.json (${builds.totalMatchesAnalyzed} partidas, parche datos ${dataPatch}, ${builds.compositions.length} composiciones reales).`
  );
}

main().catch((err) => {
  console.error('[Fatal]', err);
  process.exit(1);
});
