import { ROLE_LABELS, type RoleKey } from '../types/lol';

const BASE_CANONICAL_URL = 'https://xiviot.com/Runas/';
const DEFAULT_TITLE = 'Runas by XivIoT — Runas y Builds de LoL Reales';
const DEFAULT_DESCRIPTION =
  'Consulta runas, builds, hechizos y composiciones competitivas de League of Legends basadas exclusivamente en datos reales de alto elo en español.';

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) {
    el.setAttribute('content', content);
  }
}

export function syncDynamicSeo(
  championName?: string | null,
  championId?: string | null,
  role?: RoleKey | null,
  patch?: string | null
): string {
  const roleLabel = role ? ROLE_LABELS[role] : null;
  const patchLabel = patch ? ` (${patch})` : '';

  const title = championName
    ? `${championName}${roleLabel ? ` ${roleLabel}` : ''} · Runas y Build${patchLabel} | Runas by XivIoT`
    : DEFAULT_TITLE;

  const description = championName
    ? `Runas, hechizos de invocador, objetos principales y sinergias reales para ${championName}${
        roleLabel ? ` en ${roleLabel}` : ''
      }${patch ? ` durante el parche ${patch}` : ''}. Datos reales en Runas by XivIoT.`
    : DEFAULT_DESCRIPTION;

  const params = new URLSearchParams();
  if (championId) params.set('campeon', championId);
  if (role) params.set('rol', role);
  const query = params.toString();

  const canonicalUrl = query ? `${BASE_CANONICAL_URL}?${query}` : BASE_CANONICAL_URL;

  document.title = title;
  setMetaContent('meta[name="description"]', description);
  setMetaContent('meta[property="og:title"]', title);
  setMetaContent('meta[property="og:description"]', description);
  setMetaContent('meta[property="og:url"]', canonicalUrl);
  setMetaContent('meta[name="twitter:title"]', title);
  setMetaContent('meta[name="twitter:description"]', description);
  setMetaContent('meta[name="twitter:url"]', canonicalUrl);

  const canonicalLink = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonicalLink) {
    canonicalLink.setAttribute('href', canonicalUrl);
  }

  // Actualizar URL del navegador sin recargar la página
  try {
    const currentUrl = new URL(window.location.href);
    if (championId) {
      currentUrl.searchParams.set('campeon', championId);
    } else {
      currentUrl.searchParams.delete('campeon');
    }
    if (role) {
      currentUrl.searchParams.set('rol', role);
    } else {
      currentUrl.searchParams.delete('rol');
    }
    window.history.replaceState({}, '', currentUrl.toString());
  } catch {
    // noop
  }

  return championName
    ? `${championName}${roleLabel ? ` (${roleLabel})` : ''} — Runas y Build Real | Runas by XivIoT`
    : 'Runas by XivIoT — Runas, builds y composiciones reales de League of Legends';
}

export function readInitialUrlSelection(): { championId: string | null; role: RoleKey | null } {
  try {
    const params = new URLSearchParams(window.location.search);
    const champ = params.get('campeon');
    const roleRaw = params.get('rol') as RoleKey | null;
    const validRoles: RoleKey[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
    const role = roleRaw && validRoles.includes(roleRaw) ? roleRaw : null;
    return { championId: champ, role };
  } catch {
    return { championId: null, role: null };
  }
}
