import React, { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Crown } from 'lucide-react';
import { DiscardBoxMap, PlayerId, PlayerInfo, Tile } from '../types/okey';
import {
  COLOR_LABELS_TR,
  CREAM_TILE_DOT_CLASS,
  CREAM_TILE_TEXT_CLASS,
  OKEY_DECK_CARD_IMG,
} from '../utils/okeyLogic';
import { BlackOkeyTile } from './BlackOkeyTile';

interface GameTableProps {
  players: Record<PlayerId, PlayerInfo>;
  activeTurn: PlayerId;
  indicatorTile: Tile;
  deckCount: number;
  myTileCount: number;
  turnSecondsLeft: number;
  eliminatedPlayers: Record<PlayerId, boolean>;
  canDraw: boolean;
  onDrawTile: () => void;
  discards: DiscardBoxMap;
  canTakeFromZeynep: boolean;
  onTakeFromZeynep: (targetSlotIndex?: number) => void;
  discardBoxRef: RefObject<HTMLDivElement | null>;
  rackSlotRefs: RefObject<(HTMLDivElement | null)[]>;
  onZeynepDragHover: (slotIndex: number | null) => void;
  isDraggingTile: boolean;
  isDragOverDiscard: boolean;
  canDeclareIndicator?: boolean;
  onDeclareIndicator?: () => void;
}

interface ZeynepDragState {
  tile: Tile;
  startX: number;
  startY: number;
  moved: boolean;
  hoverSlot: number | null;
}

function LaurelWreathSvg({ color }: { color: string }) {
  return (
    <svg
      viewBox="0 0 80 72"
      className="pointer-events-none absolute -inset-x-[10px] -bottom-[4px] w-[66px] h-[58px] z-10"
      fill="none"
      aria-hidden="true"
    >
      <g fill={color} opacity="0.95">
        <ellipse cx="12" cy="40" rx="5.5" ry="2.6" transform="rotate(-55 12 40)" />
        <ellipse cx="11" cy="30" rx="5.5" ry="2.5" transform="rotate(-70 11 30)" />
        <ellipse cx="14" cy="20" rx="5.2" ry="2.4" transform="rotate(-48 14 20)" />
        <ellipse cx="16" cy="49" rx="5.5" ry="2.6" transform="rotate(-25 16 49)" />
        <ellipse cx="24" cy="56" rx="5.5" ry="2.5" transform="rotate(-8 24 56)" />
      </g>
      <g fill={color} opacity="0.95">
        <ellipse cx="68" cy="40" rx="5.5" ry="2.6" transform="rotate(55 68 40)" />
        <ellipse cx="69" cy="30" rx="5.5" ry="2.5" transform="rotate(70 69 30)" />
        <ellipse cx="66" cy="20" rx="5.2" ry="2.4" transform="rotate(48 66 20)" />
        <ellipse cx="64" cy="49" rx="5.5" ry="2.6" transform="rotate(25 64 49)" />
        <ellipse cx="56" cy="56" rx="5.5" ry="2.5" transform="rotate(8 56 56)" />
      </g>
    </svg>
  );
}

function SeatAvatar({
  player,
  displayTileCount,
  isTurn,
  turnSecondsLeft,
  isEliminated,
  crowned = false,
}: {
  player: PlayerInfo;
  displayTileCount: number;
  isTurn: boolean;
  turnSecondsLeft: number;
  isEliminated: boolean;
  crowned?: boolean;
}) {
  const haloClass =
    player.ringColor === 'purple'
      ? 'ring-halo-purple'
      : player.ringColor === 'blue'
      ? 'ring-halo-blue'
      : player.ringColor === 'green'
      ? 'ring-halo-green'
      : 'ring-halo-gold';

  const laurelColor =
    player.ringColor === 'purple'
      ? '#c084fc'
      : player.ringColor === 'blue'
      ? '#38bdf8'
      : player.ringColor === 'green'
      ? '#4ade80'
      : '#fbbf24';

  const borderColor = isEliminated
    ? 'border-rose-500/80'
    : player.ringColor === 'purple'
    ? 'border-purple-400/80'
    : player.ringColor === 'blue'
    ? 'border-sky-400/80'
    : player.ringColor === 'green'
    ? 'border-emerald-400/80'
    : 'border-amber-400/80';

  const radius = 29;
  const circumference = 2 * Math.PI * radius;
  const progress = Math.max(0, Math.min(1, turnSecondsLeft / 40));
  const dashOffset = circumference * (1 - progress);
  const isDanger = isTurn && turnSecondsLeft <= 5;

  return (
    <div
      className={`relative flex flex-col items-center select-none transition-opacity duration-300 ${
        isEliminated ? 'opacity-45 grayscale' : 'opacity-100'
      }`}
    >
      {crowned && (
        <Crown
          className="w-4 h-4 text-amber-300 fill-amber-400 drop-shadow-[0_2px_6px_rgba(250,204,21,0.9)] -mb-1 z-30"
          strokeWidth={2.2}
        />
      )}
      <div className="relative">
        <LaurelWreathSvg color={laurelColor} />

        {/* Live 25-second circular countdown ring around active player's portrait (below level number) */}
        {isTurn && !isEliminated && (
          <svg
            viewBox="0 0 66 66"
            className={`pointer-events-none absolute -inset-[7px] w-[64px] h-[64px] -rotate-90 z-10 ${
              isDanger
                ? 'animate-pulse drop-shadow-[0_0_12px_rgba(255,46,76,0.98)]'
                : 'drop-shadow-[0_0_10px_rgba(74,222,128,0.9)]'
            }`}
            aria-hidden="true"
          >
            <circle
              cx="33"
              cy="33"
              r={radius}
              fill="none"
              stroke="rgba(0,0,0,0.48)"
              strokeWidth="4"
            />
            <circle
              cx="33"
              cy="33"
              r={radius}
              fill="none"
              stroke={isDanger ? '#ff2e4c' : '#4ade80'}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 0.9s linear, stroke 0.2s ease' }}
            />
          </svg>
        )}

        <div
          className={`relative z-20 w-[50px] h-[50px] rounded-full p-[3px] transition-all duration-200 ${haloClass} ${
            isTurn && !isEliminated
              ? isDanger
                ? 'shadow-[0_0_24px_rgba(255,46,76,0.95)]'
                : 'ring-active-turn'
              : ''
          }`}
        >
          <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border border-white/50 flex items-center justify-center">
            <span className="font-display text-[17px] font-extrabold text-amber-200 select-none">
              {player.name.charAt(0).toUpperCase()}
            </span>
            {player.avatarUrl && (
              <img
                src={player.avatarUrl}
                alt={player.name}
                loading="eager"
                className="absolute inset-0 w-full h-full object-cover object-center block"
              />
            )}
          </div>
        </div>

        {/* Blue Level Badge placed outside avatar stacking context so it always renders ABOVE the timer ring */}
        <span className="absolute -bottom-0.5 -right-1 z-40 min-w-[18px] h-[15px] px-1 rounded-full bg-gradient-to-b from-sky-400 to-blue-700 border border-white/85 text-[9px] font-extrabold text-white flex items-center justify-center tabular-nums leading-none shadow">
          {player.level}
        </span>
      </div>

      {/* Crisp black-gold nameplate showing live tile count or eliminated status */}
      <div
        className={`relative z-40 mt-2 rounded-md bg-black/90 border ${borderColor} px-1.5 py-[1px] text-center shadow-md`}
      >
        <div className="text-[9.5px] font-extrabold text-white leading-tight whitespace-nowrap">
          {player.name}
          {isEliminated ? (
            <span className="text-rose-400 ml-1">Atıldı</span>
          ) : (
            <span className="text-amber-300 ml-1 tabular-nums">
              {displayTileCount}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

export function GameTable({
  players,
  activeTurn,
  indicatorTile,
  deckCount,
  myTileCount,
  turnSecondsLeft,
  eliminatedPlayers,
  canDraw,
  onDrawTile,
  discards,
  canTakeFromZeynep,
  onTakeFromZeynep,
  discardBoxRef,
  rackSlotRefs,
  onZeynepDragHover,
  isDraggingTile,
  isDragOverDiscard,
  canDeclareIndicator,
  onDeclareIndicator,
}: GameTableProps) {
  const [zDrag, setZDrag] = useState<ZeynepDragState | null>(null);
  const zDragRef = useRef<ZeynepDragState | null>(null);
  const zCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const floatingZRef = useRef<HTMLDivElement | null>(null);
  const slotRectsRef = useRef<(DOMRect | null)[]>([]);

  const setFloatingZRef = useCallback((el: HTMLDivElement | null) => {
    floatingZRef.current = el;
    if (el) {
      const { x, y } = zCoordsRef.current;
      el.style.transform = `translate3d(${x - 20}px, ${y - 26}px, 0) scale(1.16)`;
    }
  }, []);

  const cacheRackRects = () => {
    const els = rackSlotRefs.current;
    slotRectsRef.current = Array.from({ length: 24 }, (_, i) =>
      els && els[i] ? els[i]!.getBoundingClientRect() : null
    );
  };

  const hitTestRackSlotFast = (clientX: number, clientY: number): number | null => {
    const rects = slotRectsRef.current;
    for (let i = 0; i < rects.length; i += 1) {
      const r = rects[i];
      if (!r) continue;
      if (
        clientX >= r.left - 4 &&
        clientX <= r.right + 4 &&
        clientY >= r.top - 4 &&
        clientY <= r.bottom + 4
      ) {
        return i;
      }
    }
    return null;
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const cur = zDragRef.current;
      if (!cur) return;
      const x = e.clientX;
      const y = e.clientY;
      zCoordsRef.current.x = x;
      zCoordsRef.current.y = y;

      const moved = cur.moved || Math.hypot(x - cur.startX, y - cur.startY) > 5;
      if (moved) {
        e.preventDefault();
        if (floatingZRef.current) {
          floatingZRef.current.style.transform = `translate3d(${x - 20}px, ${y - 26}px, 0) scale(1.16)`;
        }
      }

      const hoverSlot = moved ? hitTestRackSlotFast(x, y) : null;
      if (hoverSlot !== cur.hoverSlot) {
        onZeynepDragHover(hoverSlot);
      }

      if (moved !== cur.moved || hoverSlot !== cur.hoverSlot) {
        const next: ZeynepDragState = {
          ...cur,
          moved,
          hoverSlot,
        };
        zDragRef.current = next;
        setZDrag(next);
      }
    };

    const handleUp = (e: PointerEvent) => {
      const cur = zDragRef.current;
      if (!cur) return;
      const hoverSlot = hitTestRackSlotFast(e.clientX, e.clientY);
      const wasMoved = cur.moved;

      zDragRef.current = null;
      setZDrag(null);
      onZeynepDragHover(null);

      if (!wasMoved) {
        onTakeFromZeynep();
      } else if (hoverSlot !== null) {
        onTakeFromZeynep(hoverSlot);
      }
    };

    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [onTakeFromZeynep, onZeynepDragHover]);

  const startZeynepDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!canTakeFromZeynep || !discards.bottomLeft) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    cacheRackRects();
    zCoordsRef.current = { x: e.clientX, y: e.clientY };
    const next: ZeynepDragState = {
      tile: discards.bottomLeft,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      hoverSlot: null,
    };
    zDragRef.current = next;
    setZDrag(next);
  };

  return (
    <section
      aria-label="Okey Masası"
      className="relative z-10 w-full px-1.5 pt-4 pb-3 select-none"
    >
      {/* Full-width big red oval table + visible 3D pedestal base */}
      <div className="relative w-full">
        {/* Table Pedestal / Wooden-Gold Base beneath the oval table */}
        <div
          aria-hidden="true"
          className="absolute -bottom-[20px] left-1/2 -translate-x-1/2 w-[88%] h-[38px] rounded-b-[999px] bg-gradient-to-b from-[#7a4e09] via-[#3a2104] to-[#120801] border-x-2 border-b-2 border-amber-400/75 shadow-[0_16px_30px_rgba(0,0,0,0.9),inset_0_4px_10px_rgba(255,216,120,0.22)] z-0"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-[32px] left-1/2 -translate-x-1/2 w-[38%] h-[18px] rounded-b-xl bg-gradient-to-b from-[#553306] via-[#261402] to-[#0f0701] border-x border-b border-amber-400/60 shadow-[0_8px_18px_rgba(0,0,0,0.85)] z-0"
        />

        {/* BIG FULL-WIDTH RED OVAL TABLE WITH THICK GOLD RIM */}
        <div className="oval-gold-rim relative z-10 w-full h-[208px] sm:h-[222px] rounded-[999px] p-[10px]">
          <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/65 flex flex-col items-center justify-center pt-2 px-10 overflow-hidden">
            {/* Double concentric gold filigree pinstripes inside the velvet oval */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[6px] rounded-[999px] border border-amber-300/48"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[10px] rounded-[999px] border border-dashed border-amber-200/28"
            />
            {/* Top velvet spotlight sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_40%_at_50%_18%,rgba(255,232,216,0.24),transparent_68%)]"
            />
            {/* Subtle left & right gold diamond inlays */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[24px] top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-amber-300/55 shadow-[0_0_8px_rgba(251,191,36,0.5)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-[24px] top-1/2 -translate-y-1/2 w-2 h-2 rotate-45 bg-amber-300/55 shadow-[0_0_8px_rgba(251,191,36,0.5)]"
            />

            {/* Center 3 Items Left-to-Right:
                1. Left: Deste (face-down deck -> clicking draws 1 tile, DESTE -1)
                2. Middle: Gösterge
                3. Right: Taş Çek (face-down tile -> clicking draws 1 tile)
            */}
            <div className="relative z-10 flex items-end justify-center gap-3.5 sm:gap-5">
              {/* 1. DESTE -> clicking draws 1 tile & decrements DESTE */}
              <button
                type="button"
                onClick={onDrawTile}
                disabled={!canDraw}
                aria-label="Desteden 1 taş çek"
                className={`flex flex-col items-center transition-transform duration-75 ${
                  canDraw
                    ? 'cursor-pointer hover:scale-105 active:scale-95'
                    : 'cursor-not-allowed opacity-55'
                }`}
              >
                <div className="relative w-[46px] h-[60px] rounded-[7px] overflow-hidden border-[1.5px] border-amber-300 shadow-[0_4px_0_#4a2d04,0_8px_16px_rgba(0,0,0,0.78)] bg-[#690710] flex items-center justify-center">
                  <img
                    src={OKEY_DECK_CARD_IMG}
                    alt="Deste taşı"
                    className="w-full h-full object-cover scale-[1.28]"
                  />
                </div>
                <span className="mt-1.5 rounded bg-black/84 border border-amber-400/75 px-2 py-[2px] text-[9.5px] font-extrabold text-amber-200 whitespace-nowrap tabular-nums shadow">
                  DESTE {deckCount}
                </span>
              </button>

              {/* 2. Random Indicator tile (1..13 with real color) -> GÖSTERGE */}
              <div className="flex flex-col items-center">
                <div
                  aria-label={`Gösterge taşı ${COLOR_LABELS_TR[indicatorTile.color]} ${indicatorTile.value}`}
                  className={`cream-okey-tile w-[46px] h-[60px] rounded-[7px] flex flex-col items-center justify-center select-none shadow-[0_4px_0_#917441,0_10px_18px_rgba(0,0,0,0.75)] ${
                    canDeclareIndicator ? 'ring-2 ring-yellow-300 shadow-[0_0_20px_rgba(250,204,21,0.95)]' : ''
                  }`}
                >
                  <span
                    className={`font-display font-extrabold text-[26px] leading-none tabular-nums ${CREAM_TILE_TEXT_CLASS[indicatorTile.color]}`}
                  >
                    {indicatorTile.value}
                  </span>
                  <span
                    className={`w-2.5 h-2.5 rounded-full mt-1.5 shadow-sm ${CREAM_TILE_DOT_CLASS[indicatorTile.color]}`}
                  />
                </div>
                {canDeclareIndicator && onDeclareIndicator ? (
                  <button
                    type="button"
                    onClick={onDeclareIndicator}
                    className="mt-1.5 rounded bg-gradient-to-b from-yellow-300 to-amber-500 border border-yellow-100 px-2 py-[2px] text-[9.5px] font-extrabold text-[#1f1002] whitespace-nowrap shadow-[0_0_12px_rgba(250,204,21,0.85)] animate-pulse cursor-pointer"
                  >
                    GÖSTERGE!
                  </button>
                ) : (
                  <span className="mt-1.5 rounded bg-black/84 border border-amber-400/75 px-2 py-[2px] text-[9.5px] font-extrabold text-amber-200 whitespace-nowrap shadow">
                    GÖSTERGE
                  </span>
                )}
              </div>

              {/* 3. Face-down TAŞ ÇEK (tile back so drawn tile stays hidden) */}
              <button
                type="button"
                onClick={onDrawTile}
                disabled={!canDraw}
                aria-label="Taş çek"
                className={`flex flex-col items-center transition-transform duration-75 ${
                  canDraw
                    ? 'cursor-pointer hover:scale-105 active:scale-95'
                    : 'cursor-not-allowed opacity-55'
                }`}
              >
                <div
                  className={`p-[2px] rounded-[9px] border border-dashed ${
                    canDraw
                      ? 'border-amber-300 shadow-[0_0_18px_rgba(250,204,21,0.72)]'
                      : 'border-amber-300/35'
                  }`}
                >
                  <div className="relative w-[42px] h-[56px] rounded-[7px] overflow-hidden border-[1.5px] border-amber-300/85 bg-[#690710] shadow-[0_4px_0_#4a2d04,0_8px_14px_rgba(0,0,0,0.72)] select-none">
                    <img
                      src={OKEY_DECK_CARD_IMG}
                      alt="Kapalı çekilecek taş"
                      className="w-full h-full object-cover scale-[1.28]"
                    />
                  </div>
                </div>
                <span className="mt-1 rounded bg-black/84 border border-amber-300/80 px-2 py-[2px] text-[9.5px] font-extrabold text-yellow-200 whitespace-nowrap shadow">
                  TAŞ ÇEK
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* TOP SEAT: Kral_Okey (42, 12) */}
        <div className="absolute -top-[34px] left-1/2 -translate-x-1/2 z-30">
          <SeatAvatar
            player={players.karsi}
            displayTileCount={players.karsi.tileCount}
            isTurn={activeTurn === 'karsi'}
            turnSecondsLeft={turnSecondsLeft}
            isEliminated={eliminatedPlayers.karsi}
            crowned
          />
        </div>

        {/* LEFT SEAT: Zeynep (38, 11) */}
        <div className="absolute top-1/2 -translate-y-1/2 -left-[2px] z-30">
          <SeatAvatar
            player={players.zeynep}
            displayTileCount={players.zeynep.tileCount}
            isTurn={activeTurn === 'zeynep'}
            turnSecondsLeft={turnSecondsLeft}
            isEliminated={eliminatedPlayers.zeynep}
          />
        </div>

        {/* RIGHT SEAT: Baran_07 (51, 13) */}
        <div className="absolute top-1/2 -translate-y-1/2 -right-[2px] z-30">
          <SeatAvatar
            player={players.baran}
            displayTileCount={players.baran.tileCount}
            isTurn={activeTurn === 'baran'}
            turnSecondsLeft={turnSecondsLeft}
            isEliminated={eliminatedPlayers.baran}
          />
        </div>

        {/* BOTTOM SEAT: Sen (47, LIVE myTileCount) */}
        <div className="absolute -bottom-[26px] left-1/2 -translate-x-1/2 z-30">
          <SeatAvatar
            player={players.sen}
            displayTileCount={myTileCount}
            isTurn={activeTurn === 'sen'}
            turnSecondsLeft={turnSecondsLeft}
            isEliminated={eliminatedPlayers.sen}
            crowned
          />
        </div>

        {/* CORNER 4 (TOP-LEFT): Elif'in attığı yer */}
        <div
          aria-label="Elif taş atma yeri"
          className="absolute -top-[14px] left-[44px] sm:left-[58px] z-30 w-[42px] h-[54px] rounded-[8px] border-[1.5px] border-dashed border-amber-300/80 bg-black/72 flex items-center justify-center shadow-[0_3px_8px_rgba(0,0,0,0.62)]"
        >
          {discards.topLeft && (
            <BlackOkeyTile tile={discards.topLeft} variant="black" size="sm" />
          )}
        </div>

        {/* CORNER 3 (TOP-RIGHT): Baran'ın attığı yer */}
        <div
          aria-label="Baran taş atma yeri"
          className="absolute -top-[14px] right-[44px] sm:right-[58px] z-30 w-[42px] h-[54px] rounded-[8px] border-[1.5px] border-dashed border-sky-300/80 bg-black/72 flex items-center justify-center shadow-[0_3px_8px_rgba(0,0,0,0.62)]"
        >
          {discards.topRight && (
            <BlackOkeyTile tile={discards.topRight} variant="black" size="sm" />
          )}
        </div>

        {/* CORNER 1 (BOTTOM-LEFT): Zeynep bana atıyor, sürükleyerek veya basarak tahtaya alabilirim */}
        <button
          type="button"
          onPointerDown={startZeynepDrag}
          disabled={!canTakeFromZeynep || !discards.bottomLeft}
          aria-label="Zeynep'in attığı taşı tahtaya sürükle veya al"
          className={`absolute -bottom-[10px] left-[44px] sm:left-[58px] z-30 w-[42px] h-[54px] rounded-[8px] border-[1.5px] border-dashed flex items-center justify-center touch-none transition-transform duration-75 ${
            discards.bottomLeft && canTakeFromZeynep
              ? 'border-amber-300 bg-black/76 incoming-tile-glow cursor-grab active:cursor-grabbing hover:scale-105'
              : 'border-purple-300/75 bg-black/72 shadow-[0_3px_8px_rgba(0,0,0,0.62)] cursor-default'
          }`}
        >
          {discards.bottomLeft && (
            <div className={zDrag?.moved ? 'opacity-25' : 'opacity-100'}>
              <BlackOkeyTile tile={discards.bottomLeft} variant="black" size="sm" />
            </div>
          )}
        </button>

        {/* CORNER 2 (BOTTOM-RIGHT): Benim attığım yer (hızlı sürükle bırak) */}
        <div
          ref={discardBoxRef}
          aria-label="Sen taş atma yeri"
          className={`absolute -bottom-[10px] right-[44px] sm:right-[58px] z-30 w-[42px] h-[54px] rounded-[8px] border-[1.5px] border-dashed flex items-center justify-center transition-transform duration-75 ${
            isDragOverDiscard
              ? 'border-yellow-200 bg-amber-400/25 scale-108 shadow-[0_0_14px_rgba(250,204,21,0.85)]'
              : isDraggingTile
              ? 'border-amber-300 bg-black/76 shadow-[0_0_10px_rgba(250,204,21,0.6)]'
              : 'border-emerald-300/80 bg-black/72 shadow-[0_3px_8px_rgba(0,0,0,0.62)]'
          }`}
        >
          {discards.bottomRight && (
            <BlackOkeyTile tile={discards.bottomRight} variant="black" size="sm" />
          )}
        </div>
      </div>

      {/* Floating Tile while dragging Zeynep's thrown tile onto the rack */}
      {zDrag?.moved && (
        <div
          ref={setFloatingZRef}
          className="fixed top-0 left-0 z-50 pointer-events-none"
          style={{
            width: 40,
            height: 52,
            willChange: 'transform',
            boxShadow:
              '0 8px 16px rgba(0, 0, 0, 0.58), 0 0 0 1.5px rgba(250, 204, 21, 0.85)',
            borderRadius: 6,
          }}
        >
          <BlackOkeyTile tile={zDrag.tile} variant="black" size="rack" />
        </div>
      )}
    </section>
  );
}
