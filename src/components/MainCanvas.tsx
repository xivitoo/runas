import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getChampionIconUrl,
  getRuneIconUrl,
  STAT_SHARD_ROWS,
} from '../services/dataService';
import {
  ROLE_LABELS,
  TAG_LABELS,
  type BuildsDataset,
  type CanvasMode,
  type ChampionDetailPayload,
  type ChampionEntry,
  type CompositionEntry,
  type DDragonBundle,
  type RoleKey,
  type TooltipPayload,
} from '../types/lol';
import { CenterFocusIcon, MinusIcon, PlusIcon } from './Icons';

interface MainCanvasProps {
  ddragon: DDragonBundle;
  builds: BuildsDataset;
  canvasMode: CanvasMode;
  selectedChampion: ChampionEntry | null;
  selectedRole: RoleKey | null;
  championDetail: ChampionDetailPayload | null;
  selectedComposition: CompositionEntry | null;
  isDark: boolean;
  recenterSignal: number;
  onTooltipChange: (tooltip: TooltipPayload | null) => void;
}

interface HitTarget {
  x: number;
  y: number;
  r: number;
  rect?: { w: number; h: number };
  tooltip: Omit<TooltipPayload, 'x' | 'y'>;
}

interface ViewportState {
  x: number;
  y: number;
  scale: number;
}

export const MainCanvas: React.FC<MainCanvasProps> = ({
  ddragon,
  builds,
  canvasMode,
  selectedChampion,
  selectedRole,
  championDetail,
  selectedComposition,
  isDark,
  recenterSignal,
  onTooltipChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<ViewportState>({ x: 0, y: 0, scale: 1 });
  const velocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const draggingRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    moved: boolean;
    lastTime: number;
  }>({ active: false, lastX: 0, lastY: 0, moved: false, lastTime: 0 });
  const pinchRef = useRef<{ active: boolean; lastDist: number }>({ active: false, lastDist: 0 });
  const hitTargetsRef = useRef<HitTarget[]>([]);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const redrawTriggerRef = useRef<() => void>(() => {});

  // Selección manual de árbol cuando el usuario explora Data Dragon sin estadísticas de partida aún
  const [inspectPrimaryId, setInspectPrimaryId] = useState<number>(8000);
  const [inspectSubId, setInspectSubId] = useState<number>(8200);

  const roleStats = useMemo(() => {
    if (!selectedChampion || !selectedRole) return null;
    return selectedChampion.roles[selectedRole] || null;
  }, [selectedChampion, selectedRole]);

  const activeRunes = roleStats?.runes || null;

  // Sincroniza árboles inspeccionados si hay runas reales
  useEffect(() => {
    if (activeRunes) {
      setInspectPrimaryId(activeRunes.primaryStyle);
      setInspectSubId(activeRunes.subStyle);
    }
  }, [activeRunes]);

  const getCachedImage = useCallback((url: string): HTMLImageElement | null => {
    const cache = imageCacheRef.current;
    const existing = cache.get(url);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      redrawTriggerRef.current();
    };
    img.src = url;
    cache.set(url, img);
    return null;
  }, []);

  const resetViewport = useCallback(() => {
    const canvas = canvasRef.current;
    const width = canvas ? canvas.clientWidth : 900;
    const isNarrow = width < 640;
    viewportRef.current = {
      x: 0,
      y: isNarrow ? -20 : 18,
      scale: isNarrow ? 0.64 : 0.94,
    };
    velocityRef.current = { vx: 0, vy: 0 };
    redrawTriggerRef.current();
  }, []);

  useEffect(() => {
    resetViewport();
  }, [recenterSignal, canvasMode, selectedChampion?.id, selectedRole, selectedComposition?.id, resetViewport]);

  const zoomBy = useCallback((factor: number) => {
    const cur = viewportRef.current;
    const nextScale = Math.min(2.1, Math.max(0.42, cur.scale * factor));
    viewportRef.current = { ...cur, scale: nextScale };
    redrawTriggerRef.current();
  }, []);

  // Dibujo principal del lienzo HTML5
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === 0 || height === 0) return;

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    const palette = isDark
      ? {
          bg: '#0f0f0f',
          grid: 'rgba(255,255,255,0.04)',
          surface: '#171717',
          surfaceAlt: '#1f1f1f',
          border: '#2e2e2e',
          text: '#fafafa',
          muted: '#a3a3a3',
          activeRing: '#ffffff',
          activeBg: '#262626',
          line: '#404040',
          lineActive: '#fafafa',
        }
      : {
          bg: '#f5f5f5',
          grid: 'rgba(0,0,0,0.045)',
          surface: '#ffffff',
          surfaceAlt: '#fafafa',
          border: '#d4d4d4',
          text: '#0a0a0a',
          muted: '#737373',
          activeRing: '#171717',
          activeBg: '#e5e5e5',
          line: '#d4d4d4',
          lineActive: '#171717',
        };

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Fondo base
    ctx.fillStyle = palette.bg;
    ctx.fillRect(0, 0, width, height);

    const vp = viewportRef.current;
    const centerX = width / 2 + vp.x;
    const centerY = height / 2 + vp.y;

    // Retícula sutil de coordenadas
    const gridSpacing = 44 * vp.scale;
    if (gridSpacing >= 14) {
      ctx.strokeStyle = palette.grid;
      ctx.lineWidth = 1;
      const offsetX = ((centerX % gridSpacing) + gridSpacing) % gridSpacing;
      const offsetY = ((centerY % gridSpacing) + gridSpacing) % gridSpacing;
      ctx.beginPath();
      for (let gx = offsetX; gx < width; gx += gridSpacing) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = offsetY; gy < height; gy += gridSpacing) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();
    }

    ctx.translate(centerX, centerY);
    ctx.scale(vp.scale, vp.scale);

    const targets: HitTarget[] = [];

    const drawCircleImage = (
      x: number,
      y: number,
      r: number,
      imgUrl: string | null,
      fallbackLabel: string,
      active: boolean,
      dimmed: boolean
    ) => {
      ctx.save();
      ctx.globalAlpha = dimmed ? 0.25 : 1;

      // Fondo del nodo
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = active ? palette.activeBg : palette.surface;
      ctx.fill();

      // Recorte circular + imagen
      const img = imgUrl ? getCachedImage(imgUrl) : null;
      if (img) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r - 2, 0, Math.PI * 2);
        ctx.clip();
        if ('filter' in ctx) {
          ctx.filter = dimmed ? 'grayscale(100%)' : 'none';
        }
        ctx.drawImage(img, x - (r - 2), y - (r - 2), (r - 2) * 2, (r - 2) * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = palette.text;
        ctx.font = `600 ${Math.round(r * 0.55)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fallbackLabel.slice(0, 2).toUpperCase(), x, y);
      }

      // Anillo / Borde
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.lineWidth = active ? 3 : 1;
      ctx.strokeStyle = active ? palette.activeRing : palette.border;
      ctx.stroke();

      ctx.restore();
    };

    const drawRoundedPanel = (x: number, y: number, w: number, h: number, radius = 18) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = palette.border;
      ctx.stroke();
    };

    if (canvasMode === 'runes') {
      const primaryTree =
        ddragon.runes.find((t) => t.id === (activeRunes?.primaryStyle ?? inspectPrimaryId)) ||
        ddragon.runes[0];
      const subTree =
        ddragon.runes.find((t) => t.id === (activeRunes?.subStyle ?? inspectSubId)) ||
        ddragon.runes.find((t) => t.id !== primaryTree?.id) ||
        ddragon.runes[1];

      // Encabezado contextual en el lienzo
      ctx.fillStyle = palette.text;
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const titleText = selectedChampion
        ? `${selectedChampion.name}${selectedRole ? ` · ${ROLE_LABELS[selectedRole]}` : ''}`
        : 'Árbol Visual de Runas';
      ctx.fillText(titleText, 0, -246);

      ctx.fillStyle = palette.muted;
      ctx.font = '500 12px "JetBrains Mono", monospace';
      const subtitleText = activeRunes
        ? `Página óptima real · ${roleStats?.matches ?? 0} partidas · ${roleStats?.winrate ?? 0}% WR`
        : `Catálogo oficial es_ES (${ddragon.meta.version}) · Sin partidas recolectadas aún para este rol`;
      ctx.fillText(subtitleText, 0, -222);

      // Panel Primario (izquierda)
      if (primaryTree) {
        drawRoundedPanel(-350, -190, 320, 440, 20);
        drawCircleImage(
          -285,
          -148,
          20,
          getRuneIconUrl(primaryTree.icon),
          primaryTree.name,
          true,
          false
        );
        ctx.fillStyle = palette.text;
        ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(primaryTree.name, -252, -153);
        ctx.fillStyle = palette.muted;
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Rama principal', -252, -135);

        const rowYs = [-82, 8, 98, 188];
        const activePositions: Array<{ x: number; y: number }> = [];

        // Calcular posiciones activas para trazar líneas de conexión primero
        primaryTree.slots.forEach((slot, sIdx) => {
          const count = slot.runes.length;
          const spacing = count === 4 ? 68 : 82;
          const startX = -190 - ((count - 1) * spacing) / 2;
          slot.runes.forEach((rune, rIdx) => {
            if (activeRunes?.primaryPerks.includes(rune.id)) {
              activePositions.push({ x: startX + rIdx * spacing, y: rowYs[sIdx] });
            }
          });
        });

        if (activePositions.length > 1) {
          ctx.save();
          ctx.strokeStyle = palette.lineActive;
          ctx.lineWidth = 2;
          ctx.beginPath();
          activePositions.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();
          ctx.restore();
        } else {
          // Línea guía neutra entre filas
          ctx.save();
          ctx.strokeStyle = palette.line;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-190, rowYs[0]);
          ctx.lineTo(-190, rowYs[3]);
          ctx.stroke();
          ctx.restore();
        }

        primaryTree.slots.forEach((slot, sIdx) => {
          const count = slot.runes.length;
          const spacing = count === 4 ? 68 : 82;
          const startX = -190 - ((count - 1) * spacing) / 2;
          const radius = sIdx === 0 ? 28 : 22;

          slot.runes.forEach((rune, rIdx) => {
            const rx = startX + rIdx * spacing;
            const ry = rowYs[sIdx];
            const isActive = Boolean(activeRunes?.primaryPerks.includes(rune.id));
            const isDimmed = Boolean(activeRunes) && !isActive;

            drawCircleImage(
              rx,
              ry,
              radius,
              getRuneIconUrl(rune.icon),
              rune.name,
              isActive,
              isDimmed
            );

            targets.push({
              x: rx,
              y: ry,
              r: radius + 4,
              tooltip: {
                title: rune.name,
                subtitle: `${primaryTree.name} · ${sIdx === 0 ? 'Runa clave' : `Ranura ${sIdx}`}`,
                description: rune.longDesc || rune.shortDesc,
              },
            });
          });
        });
      }

      // Panel Secundario + Fragmentos (derecha)
      if (subTree) {
        drawRoundedPanel(30, -190, 320, 440, 20);
        drawCircleImage(95, -148, 20, getRuneIconUrl(subTree.icon), subTree.name, true, false);
        ctx.fillStyle = palette.text;
        ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(subTree.name, 128, -153);
        ctx.fillStyle = palette.muted;
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Rama secundaria y fragmentos', 128, -135);

        const subRowYs = [-92, -32, 28];
        const minorSlots = subTree.slots.slice(1, 4);

        const activeSubPos: Array<{ x: number; y: number }> = [];
        minorSlots.forEach((slot, sIdx) => {
          const spacing = 80;
          const startX = 190 - ((slot.runes.length - 1) * spacing) / 2;
          slot.runes.forEach((rune, rIdx) => {
            if (activeRunes?.subPerks.includes(rune.id)) {
              activeSubPos.push({ x: startX + rIdx * spacing, y: subRowYs[sIdx] });
            }
          });
        });

        if (activeSubPos.length === 2) {
          ctx.save();
          ctx.strokeStyle = palette.lineActive;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(activeSubPos[0].x, activeSubPos[0].y);
          ctx.lineTo(activeSubPos[1].x, activeSubPos[1].y);
          ctx.stroke();
          ctx.restore();
        }

        minorSlots.forEach((slot, sIdx) => {
          const spacing = 80;
          const startX = 190 - ((slot.runes.length - 1) * spacing) / 2;
          slot.runes.forEach((rune, rIdx) => {
            const rx = startX + rIdx * spacing;
            const ry = subRowYs[sIdx];
            const isActive = Boolean(activeRunes?.subPerks.includes(rune.id));
            const isDimmed = Boolean(activeRunes) && !isActive;

            drawCircleImage(rx, ry, 20, getRuneIconUrl(rune.icon), rune.name, isActive, isDimmed);

            targets.push({
              x: rx,
              y: ry,
              r: 24,
              tooltip: {
                title: rune.name,
                subtitle: `${subTree.name} · Secundaria`,
                description: rune.longDesc || rune.shortDesc,
              },
            });
          });
        });

        // Divisor fino hacia fragmentos
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(56, 72);
        ctx.lineTo(324, 72);
        ctx.stroke();

        ctx.fillStyle = palette.muted;
        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Fragmentos de estadísticas', 190, 90);

        const shardYs = [122, 168, 214];
        STAT_SHARD_ROWS.forEach((row, rIdx) => {
          const spacing = 74;
          const startX = 190 - spacing;
          row.forEach((shard, cIdx) => {
            const sx = startX + cIdx * spacing;
            const sy = shardYs[rIdx];
            const selectedId = activeRunes?.statShards?.[rIdx];
            const isActive = selectedId === shard.id;
            const isDimmed = Boolean(activeRunes) && !isActive;

            drawCircleImage(
              sx,
              sy,
              15,
              getRuneIconUrl(shard.icon),
              shard.name,
              isActive,
              isDimmed
            );

            targets.push({
              x: sx,
              y: sy,
              r: 19,
              tooltip: {
                title: shard.name,
                subtitle: `Fragmento · Fila ${rIdx + 1}`,
                description: shard.description,
              },
            });
          });
        });
      }
    } else if (canvasMode === 'compositions') {
      const compToShow = selectedComposition || builds.compositions[0] || null;
      const synergies = championDetail?.synergies || [];

      if (selectedChampion && synergies.length > 0 && !selectedComposition) {
        // Grafo radial de sinergias del campeón seleccionado
        ctx.fillStyle = palette.text;
        ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Sinergias reales de ${selectedChampion.name}`, 0, -230);

        ctx.fillStyle = palette.muted;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(`Top ${Math.min(6, synergies.length)} compañeros en partidas analizadas`, 0, -208);

        const topSynergies = synergies.slice(0, 6);
        const radius = 165;

        topSynergies.forEach((syn, idx) => {
          const angle = (idx / topSynergies.length) * Math.PI * 2 - Math.PI / 2;
          const nx = Math.cos(angle) * radius;
          const ny = Math.sin(angle) * radius + 12;

          ctx.strokeStyle = palette.lineActive;
          ctx.lineWidth = Math.max(1.2, Math.min(3.5, syn.winrate / 22));
          ctx.beginPath();
          ctx.moveTo(0, 12);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          // Etiqueta en arista
          const mx = nx * 0.54;
          const my = 12 + (ny - 12) * 0.54;
          ctx.fillStyle = palette.surface;
          ctx.beginPath();
          ctx.roundRect(mx - 32, my - 11, 64, 22, 8);
          ctx.fill();
          ctx.strokeStyle = palette.border;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = palette.text;
          ctx.font = '600 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${syn.winrate}%`, mx, my);

          const partnerMeta = ddragon.champions[syn.championId];
          const partnerImg = partnerMeta
            ? getChampionIconUrl(ddragon.meta.version, partnerMeta.image)
            : null;
          drawCircleImage(nx, ny, 30, partnerImg, syn.championId, true, false);

          ctx.fillStyle = palette.text;
          ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(partnerMeta?.name || syn.championId, nx, ny + 44);
          ctx.fillStyle = palette.muted;
          ctx.font = '500 11px "JetBrains Mono", monospace';
          ctx.fillText(`${ROLE_LABELS[syn.role]} · ${syn.matches}p`, nx, ny + 60);

          targets.push({
            x: nx,
            y: ny,
            r: 34,
            tooltip: {
              title: `${partnerMeta?.name || syn.championId} (${ROLE_LABELS[syn.role]})`,
              subtitle: `Sinergia con ${selectedChampion.name}`,
              description: `${syn.winrate}% de victorias en ${syn.matches} partidas reales juntos.`,
            },
          });
        });

        const mainMeta = ddragon.champions[selectedChampion.id];
        drawCircleImage(
          0,
          12,
          38,
          mainMeta ? getChampionIconUrl(ddragon.meta.version, mainMeta.image) : null,
          selectedChampion.name,
          true,
          false
        );
      } else if (compToShow) {
        // Mapa táctico de composición real
        drawRoundedPanel(-330, -195, 660, 410, 22);

        ctx.fillStyle = palette.text;
        ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${compToShow.label} · ${compToShow.archetype}`, 0, -230);

        ctx.fillStyle = palette.muted;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(
          `${compToShow.winrate}% Victoria · ${compToShow.matches} partidas reales`,
          0,
          -208
        );

        // Coordenadas tácticas en el mapa de la Grieta
        const laneCoords: Record<RoleKey, { x: number; y: number }> = {
          TOP: { x: -200, y: -105 },
          JUNGLE: { x: -85, y: -15 },
          MIDDLE: { x: 0, y: 12 },
          BOTTOM: { x: 185, y: 118 },
          UTILITY: { x: 105, y: 145 },
        };

        // Líneas de enlace del equipo
        ctx.strokeStyle = palette.line;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        compToShow.picks.forEach((p, idx) => {
          const pt = laneCoords[p.role];
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();

        compToShow.picks.forEach((pick) => {
          const pt = laneCoords[pick.role];
          const cMeta = ddragon.champions[pick.championId];
          const cUrl = cMeta ? getChampionIconUrl(ddragon.meta.version, cMeta.image) : null;
          drawCircleImage(pt.x, pt.y, 32, cUrl, pick.championId, true, false);

          ctx.fillStyle = palette.text;
          ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(cMeta?.name || pick.championId, pt.x, pt.y + 46);

          ctx.fillStyle = palette.muted;
          ctx.font = '500 11px "JetBrains Mono", monospace';
          ctx.fillText(ROLE_LABELS[pick.role], pt.x, pt.y + 62);

          targets.push({
            x: pt.x,
            y: pt.y,
            r: 36,
            tooltip: {
              title: cMeta?.name || pick.championId,
              subtitle: `${ROLE_LABELS[pick.role]} · ${compToShow.archetype}`,
              description: cMeta?.title || '',
            },
          });
        });
      } else {
        // Estado real limpio cuando totalMatchesAnalyzed === 0
        drawRoundedPanel(-290, -145, 580, 290, 22);
        ctx.fillStyle = palette.text;
        ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Composiciones y sinergias reales', 0, -55);

        ctx.fillStyle = palette.muted;
        ctx.font = '400 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(
          'Aún no hay partidas SoloQ procesadas en el conjunto de datos actual.',
          0,
          -18
        );
        ctx.fillText(
          'Cuando el recolector procese partidas reales, aquí verás tríos, dúos y quintetos ganadores.',
          0,
          8
        );

        if (selectedChampion) {
          const meta = ddragon.champions[selectedChampion.id];
          const url = meta ? getChampionIconUrl(ddragon.meta.version, meta.image) : null;
          drawCircleImage(0, 72, 28, url, selectedChampion.name, true, false);
          ctx.fillStyle = palette.text;
          ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(
            `${selectedChampion.name} · ${selectedChampion.tags.map((t) => TAG_LABELS[t] || t).join(' / ')}`,
            0,
            116
          );
        }
      }
    } else {
      // MODO GRÁFICOS
      if (builds.totalMatchesAnalyzed > 0) {
        // Gráfica comparativa real de Winrate % por campeón en el rol activo
        const targetRole = selectedRole || 'MIDDLE';
        const rows = Object.values(builds.champions)
          .filter((c) => Boolean(c.roles[targetRole]))
          .map((c) => ({
            id: c.id,
            name: c.name,
            winrate: c.roles[targetRole]!.winrate,
            pickrate: c.roles[targetRole]!.pickrate,
            matches: c.roles[targetRole]!.matches,
          }))
          .sort((a, b) => b.winrate - a.winrate)
          .slice(0, 8);

        drawRoundedPanel(-340, -210, 680, 420, 20);
        ctx.fillStyle = palette.text;
        ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`Comparativa real de rendimiento · ${ROLE_LABELS[targetRole]}`, 0, -240);

        ctx.fillStyle = palette.muted;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(`${builds.totalMatchesAnalyzed} partidas analizadas · Parche ${builds.patch}`, 0, -218);

        rows.forEach((row, idx) => {
          const y = -158 + idx * 44;
          const isSelected = selectedChampion?.id === row.id;

          ctx.fillStyle = isSelected ? palette.text : palette.muted;
          ctx.font = `${isSelected ? '700' : '500'} 13px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(row.name, -180, y);

          // Barra fondo
          ctx.fillStyle = palette.surfaceAlt;
          ctx.beginPath();
          ctx.roundRect(-165, y - 10, 380, 20, 6);
          ctx.fill();

          // Barra real proporcional (40%..70% escala visual legible)
          const pctNorm = Math.max(0.08, Math.min(1, (row.winrate - 35) / 35));
          const barW = Math.round(380 * pctNorm);
          ctx.fillStyle = isSelected ? palette.lineActive : palette.muted;
          ctx.globalAlpha = isSelected ? 1 : 0.45;
          ctx.beginPath();
          ctx.roundRect(-165, y - 10, barW, 20, 6);
          ctx.fill();
          ctx.globalAlpha = 1;

          ctx.fillStyle = palette.text;
          ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`${row.winrate.toFixed(1)}% · ${row.matches}p`, 228, y);

          targets.push({
            x: 25,
            y,
            r: 22,
            rect: { w: 420, h: 32 },
            tooltip: {
              title: `${row.name} (${ROLE_LABELS[targetRole]})`,
              subtitle: `Pickrate ${row.pickrate.toFixed(1)}%`,
              description: `${row.winrate.toFixed(1)}% de victorias en ${row.matches} partidas reales.`,
            },
          });
        });
      } else {
        // Sin partidas procesadas: gráfica oficial Data Dragon real (Ataque, Defensa, Magia, Dificultad 0-10)
        const targetChamp =
          (selectedChampion && ddragon.champions[selectedChampion.id]) ||
          Object.values(ddragon.champions)[0];
        const allChamps = Object.values(ddragon.champions);
        const avg = allChamps.reduce(
          (acc, c) => {
            acc.attack += c.info.attack;
            acc.defense += c.info.defense;
            acc.magic += c.info.magic;
            acc.difficulty += c.info.difficulty;
            return acc;
          },
          { attack: 0, defense: 0, magic: 0, difficulty: 0 }
        );
        const count = Math.max(1, allChamps.length);

        drawRoundedPanel(-310, -180, 620, 360, 20);
        ctx.fillStyle = palette.text;
        ctx.font = '700 17px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `Perfil oficial Data Dragon · ${targetChamp?.name || 'Campeón'}`,
          0,
          -212
        );

        ctx.fillStyle = palette.muted;
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(
          `Escala Riot 0–10 frente a la media de ${count} campeones (Parche ${ddragon.meta.version})`,
          0,
          -190
        );

        const metrics = [
          {
            label: 'Daño físico',
            val: targetChamp?.info.attack ?? 0,
            mean: avg.attack / count,
          },
          {
            label: 'Resistencia',
            val: targetChamp?.info.defense ?? 0,
            mean: avg.defense / count,
          },
          {
            label: 'Poder mágico',
            val: targetChamp?.info.magic ?? 0,
            mean: avg.magic / count,
          },
          {
            label: 'Dificultad',
            val: targetChamp?.info.difficulty ?? 0,
            mean: avg.difficulty / count,
          },
        ];

        metrics.forEach((m, idx) => {
          const y = -95 + idx * 66;
          ctx.fillStyle = palette.text;
          ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(m.label, -165, y);

          ctx.fillStyle = palette.surfaceAlt;
          ctx.beginPath();
          ctx.roundRect(-148, y - 12, 340, 24, 7);
          ctx.fill();

          const barW = Math.max(12, Math.round((m.val / 10) * 340));
          ctx.fillStyle = palette.lineActive;
          ctx.beginPath();
          ctx.roundRect(-148, y - 12, barW, 24, 7);
          ctx.fill();

          // Marca de media global
          const meanX = -148 + Math.round((m.mean / 10) * 340);
          ctx.strokeStyle = palette.muted;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(meanX, y - 16);
          ctx.lineTo(meanX, y + 16);
          ctx.stroke();

          ctx.fillStyle = palette.text;
          ctx.font = '600 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`${m.val}/10 · media ${m.mean.toFixed(1)}`, 206, y);

          targets.push({
            x: 22,
            y,
            r: 24,
            rect: { w: 380, h: 36 },
            tooltip: {
              title: `${m.label}: ${m.val} / 10`,
              subtitle: `${targetChamp?.name || ''}`,
              description: `Valor oficial de Data Dragon frente a la media global de ${m.mean.toFixed(1)}/10 entre ${count} campeones.`,
            },
          });
        });
      }
    }

    hitTargetsRef.current = targets;
    ctx.restore();
  }, [
    activeRunes,
    builds,
    canvasMode,
    championDetail,
    ddragon,
    getCachedImage,
    inspectPrimaryId,
    inspectSubId,
    isDark,
    roleStats,
    selectedChampion,
    selectedComposition,
    selectedRole,
  ]);

  redrawTriggerRef.current = draw;

  useEffect(() => {
    draw();
  }, [draw]);

  // Redimensionar observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      draw();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [draw]);

  // Bucle de inercia suave
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const vel = velocityRef.current;
      if (!draggingRef.current.active && (Math.abs(vel.vx) > 0.15 || Math.abs(vel.vy) > 0.15)) {
        viewportRef.current.x += vel.vx;
        viewportRef.current.y += vel.vy;
        vel.vx *= 0.9;
        vel.vy *= 0.9;
        draw();
      } else if (!draggingRef.current.active) {
        vel.vx = 0;
        vel.vy = 0;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [draw]);

  const hitTestAtClient = useCallback(
    (clientX: number, clientY: number): HitTarget | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;

      const vp = viewportRef.current;
      const worldX = (sx - (rect.width / 2 + vp.x)) / vp.scale;
      const worldY = (sy - (rect.height / 2 + vp.y)) / vp.scale;

      for (let i = hitTargetsRef.current.length - 1; i >= 0; i--) {
        const t = hitTargetsRef.current[i];
        if (t.rect) {
          if (
            Math.abs(worldX - t.x) <= t.rect.w / 2 &&
            Math.abs(worldY - t.y) <= t.rect.h / 2
          ) {
            return t;
          }
        } else {
          const dx = worldX - t.x;
          const dy = worldY - t.y;
          if (dx * dx + dy * dy <= t.r * t.r) {
            return t;
          }
        }
      }
      return null;
    },
    []
  );

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    draggingRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      lastTime: performance.now(),
    };
    velocityRef.current = { vx: 0, vy: 0 };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (draggingRef.current.active) {
      const dx = e.clientX - draggingRef.current.lastX;
      const dy = e.clientY - draggingRef.current.lastY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        draggingRef.current.moved = true;
      }
      viewportRef.current.x += dx;
      viewportRef.current.y += dy;
      velocityRef.current = { vx: dx * 0.7, vy: dy * 0.7 };
      draggingRef.current.lastX = e.clientX;
      draggingRef.current.lastY = e.clientY;
      onTooltipChange(null);
      draw();
      return;
    }

    const hit = hitTestAtClient(e.clientX, e.clientY);
    if (hit) {
      onTooltipChange({
        ...hit.tooltip,
        x: e.clientX,
        y: e.clientY,
      });
    } else {
      onTooltipChange(null);
    }
  };

  const handleMouseUp = () => {
    draggingRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY < 0 ? 1.09 : 0.91;
    zoomBy(factor);
    onTooltipChange(null);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = { active: true, lastDist: Math.hypot(dx, dy) };
      draggingRef.current.active = false;
      return;
    }
    if (e.touches.length === 1) {
      const t = e.touches[0];
      draggingRef.current = {
        active: true,
        lastX: t.clientX,
        lastY: t.clientY,
        moved: false,
        lastTime: performance.now(),
      };
      velocityRef.current = { vx: 0, vy: 0 };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (pinchRef.current.active && e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchRef.current.lastDist > 0) {
        zoomBy(dist / pinchRef.current.lastDist);
      }
      pinchRef.current.lastDist = dist;
      return;
    }

    if (draggingRef.current.active && e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - draggingRef.current.lastX;
      const dy = t.clientY - draggingRef.current.lastY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        draggingRef.current.moved = true;
      }
      viewportRef.current.x += dx;
      viewportRef.current.y += dy;
      velocityRef.current = { vx: dx * 0.65, vy: dy * 0.65 };
      draggingRef.current.lastX = t.clientX;
      draggingRef.current.lastY = t.clientY;
      onTooltipChange(null);
      draw();
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (pinchRef.current.active && e.touches.length < 2) {
      pinchRef.current.active = false;
    }
    if (!draggingRef.current.moved && e.changedTouches.length === 1) {
      const t = e.changedTouches[0];
      const hit = hitTestAtClient(t.clientX, t.clientY);
      if (hit) {
        onTooltipChange({
          ...hit.tooltip,
          x: t.clientX,
          y: t.clientY,
        });
      } else {
        onTooltipChange(null);
      }
    }
    draggingRef.current.active = false;
  };

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          handleMouseUp();
          onTooltipChange(null);
        }}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
        aria-label="Lienzo interactivo de runas, composiciones y gráficos"
      />

      {/* Selector de árboles reales de Data Dragon cuando no hay página fijada por partidas */}
      {canvasMode === 'runes' && !activeRunes && ddragon.runes.length > 0 && (
        <div className="pointer-events-auto absolute bottom-24 left-4 z-20 flex flex-wrap items-center gap-1.5 rounded-2xl border border-neutral-200 bg-white/92 p-1.5 shadow-md backdrop-blur-md lg:bottom-5 dark:border-neutral-800 dark:bg-[#171717]/92">
          {ddragon.runes.map((tree) => {
            const isPrimary = tree.id === inspectPrimaryId;
            return (
              <button
                key={tree.id}
                type="button"
                onClick={() => {
                  if (tree.id === inspectSubId) {
                    const alt = ddragon.runes.find((t) => t.id !== tree.id);
                    if (alt) setInspectSubId(alt.id);
                  }
                  setInspectPrimaryId(tree.id);
                }}
                className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold transition-all duration-150 active:scale-[0.98] ${
                  isPrimary
                    ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                    : 'text-neutral-700 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                }`}
              >
                {tree.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Controles flotantes del lienzo abajo a la derecha (h-11 w-11) */}
      <div className="pointer-events-auto absolute bottom-24 right-4 z-20 flex flex-col gap-2 lg:bottom-5">
        <button
          type="button"
          onClick={() => zoomBy(1.18)}
          aria-label="Acercar lienzo"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
        >
          <PlusIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(0.84)}
          aria-label="Alejar lienzo"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
        >
          <MinusIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={resetViewport}
          aria-label="Centrar vista del lienzo"
          className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/92 text-neutral-900 shadow-md ring-1 ring-black/10 backdrop-blur-md transition-all duration-150 hover:bg-white active:scale-[0.98] dark:bg-[#171717]/92 dark:text-neutral-100 dark:ring-white/15 dark:hover:bg-neutral-800"
        >
          <CenterFocusIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
