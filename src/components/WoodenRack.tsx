import React, { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Crown, Trophy } from 'lucide-react';
import { Tile } from '../types/okey';
import { detectRackMeldHighlights, OkeySpec } from '../utils/okeyLogic';
import { BlackOkeyTile } from './BlackOkeyTile';

interface WoodenRackProps {
  slots: (Tile | null)[]; // 3 rows x 8 columns = 24 slots
  okeySpec: OkeySpec;
  onMoveOrSwap: (fromIndex: number, toIndex: number) => void;
  onTestWin: () => void;
  onAttemptFinish: () => void;
  onSubmitComment: (text: string) => void;
  discardBoxRef: RefObject<HTMLDivElement | null>;
  rackSlotRefs: RefObject<(HTMLDivElement | null)[]>;
  externalHoverSlot: number | null;
  canDiscard: boolean;
  canFinish: boolean;
  onDiscardTile: (fromIndex: number) => void;
  onDragStatusChange: (isDragging: boolean, isOverDiscard: boolean) => void;
}

interface DragState {
  fromIndex: number;
  tile: Tile;
  hoverSlot: number | null;
  overDiscard: boolean;
}

export function WoodenRack({
  slots,
  okeySpec,
  onMoveOrSwap,
  onTestWin,
  onAttemptFinish,
  onSubmitComment,
  discardBoxRef,
  rackSlotRefs,
  externalHoverSlot,
  canDiscard,
  canFinish,
  onDiscardTile,
  onDragStatusChange,
}: WoodenRackProps) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [commentText, setCommentText] = useState('');
  const dragRef = useRef<DragState | null>(null);
  const dragCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const floatingTileRef = useRef<HTMLDivElement | null>(null);
  const slotRectsRef = useRef<(DOMRect | null)[]>([]);
  const discardRectRef = useRef<DOMRect | null>(null);
  const meldHighlights = detectRackMeldHighlights(slots, okeySpec);

  const handleCommentSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = commentText.trim();
    if (!cleaned) return;
    onSubmitComment(cleaned);
    setCommentText('');
  };

  useEffect(() => {
    dragRef.current = drag;
  }, [drag]);

  const setFloatingRef = useCallback((el: HTMLDivElement | null) => {
    floatingTileRef.current = el;
    if (el) {
      const { x, y } = dragCoordsRef.current;
      el.style.transform = `translate3d(${x - 20}px, ${y - 26}px, 0) scale(1.16)`;
    }
  }, []);

  const cacheHitTargets = () => {
    const els = rackSlotRefs.current;
    slotRectsRef.current = Array.from({ length: 24 }, (_, i) =>
      els && els[i] ? els[i]!.getBoundingClientRect() : null
    );
    discardRectRef.current =
      canDiscard && discardBoxRef.current
        ? discardBoxRef.current.getBoundingClientRect()
        : null;
  };

  const hitTestSlotFast = (clientX: number, clientY: number) => {
    const rects = slotRectsRef.current;
    for (let i = 0; i < rects.length; i += 1) {
      const r = rects[i];
      if (!r) continue;
      if (
        clientX >= r.left &&
        clientX <= r.right &&
        clientY >= r.top &&
        clientY <= r.bottom
      ) {
        return i;
      }
    }
    return null;
  };

  const hitTestDiscardFast = (clientX: number, clientY: number) => {
    if (!canDiscard) return false;
    const r = discardRectRef.current;
    if (!r) return false;
    const pad = 18;
    return (
      clientX >= r.left - pad &&
      clientX <= r.right + pad &&
      clientY >= r.top - pad &&
      clientY <= r.bottom + pad
    );
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      e.preventDefault();

      const x = e.clientX;
      const y = e.clientY;
      dragCoordsRef.current.x = x;
      dragCoordsRef.current.y = y;

      if (floatingTileRef.current) {
        floatingTileRef.current.style.transform = `translate3d(${x - 20}px, ${y - 26}px, 0) scale(1.16)`;
      }

      const overDiscard = hitTestDiscardFast(x, y);
      const hoverSlot = overDiscard ? null : hitTestSlotFast(x, y);

      if (overDiscard !== current.overDiscard) {
        onDragStatusChange(true, overDiscard);
      }

      if (
        hoverSlot !== current.hoverSlot ||
        overDiscard !== current.overDiscard
      ) {
        const updated: DragState = {
          ...current,
          hoverSlot,
          overDiscard,
        };
        dragRef.current = updated;
        setDrag(updated);
      }
    };

    const handleUp = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const overDiscard = hitTestDiscardFast(e.clientX, e.clientY);
      const hoverSlot = overDiscard
        ? null
        : hitTestSlotFast(e.clientX, e.clientY);
      const fromIndex = current.fromIndex;

      dragRef.current = null;
      setDrag(null);
      onDragStatusChange(false, false);

      if (overDiscard) {
        onDiscardTile(fromIndex);
      } else if (hoverSlot !== null && hoverSlot !== fromIndex) {
        onMoveOrSwap(fromIndex, hoverSlot);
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
  }, [onMoveOrSwap, onDiscardTile, onDragStatusChange, canDiscard]);

  const startDrag = (index: number, e: React.PointerEvent<HTMLDivElement>) => {
    const tile = slots[index];
    if (!tile) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    cacheHitTargets();
    dragCoordsRef.current = { x: e.clientX, y: e.clientY };
    const next: DragState = {
      fromIndex: index,
      tile,
      hoverSlot: index,
      overDiscard: false,
    };
    dragRef.current = next;
    setDrag(next);
    onDragStatusChange(true, false);
  };

  return (
    <section
      aria-label="Kahverengi Istaka"
      className="relative z-10 w-full px-1.5 pt-0.5 pb-1 select-none shrink-0"
    >
      {/* Ultra-compact Bar Directly Above Rack: "Test: Kazandım" + "Bitir" + short "Yorum yaz..." & "Gönder" */}
      <div className="flex items-center justify-between gap-1 mb-1">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTestWin}
            className="shrink-0 h-[22px] px-1.5 rounded-lg bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-500 hover:brightness-110 active:scale-105 border border-yellow-100 text-[#231202] font-display text-[9px] font-extrabold tracking-wide shadow-[0_2px_6px_rgba(250,204,21,0.4),0_1px_0_#925e04] flex items-center gap-0.5 cursor-pointer transition-transform whitespace-nowrap"
          >
            <Trophy className="w-2.5 h-2.5 shrink-0" />
            <span>Test: Kazandım</span>
          </button>

          <button
            type="button"
            onClick={onAttemptFinish}
            disabled={!canFinish}
            className={`shrink-0 h-[22px] px-2 rounded-lg bg-gradient-to-b from-emerald-300 via-emerald-500 to-emerald-600 border border-emerald-100 text-[#052e16] font-display text-[9px] font-extrabold tracking-wide shadow-[0_2px_6px_rgba(16,185,129,0.4)] flex items-center transition-all whitespace-nowrap ${
              canFinish
                ? 'hover:brightness-110 active:scale-105 cursor-pointer'
                : 'opacity-45 cursor-not-allowed'
            }`}
          >
            Bitir
          </button>
        </div>

        <form
          onSubmit={handleCommentSubmit}
          className="flex items-center justify-end gap-1 shrink-0"
        >
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Yorum yaz..."
            aria-label="Yorum yaz"
            maxLength={80}
            className="w-[94px] sm:w-[116px] h-[22px] rounded-lg bg-black/72 border border-amber-400/55 px-2 text-[9.5px] text-white placeholder:text-white/55 focus:outline-none focus:border-amber-300 shadow-inner"
          />
          <button
            type="submit"
            className="shrink-0 h-[22px] px-2 rounded-lg bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 hover:brightness-110 active:scale-95 border border-yellow-100 text-[#231202] font-display text-[9.5px] font-extrabold cursor-pointer shadow-[0_2px_6px_rgba(250,204,21,0.3),0_1px_0_#925e04] transition-all whitespace-nowrap"
          >
            Gönder
          </button>
        </form>
      </div>

      {/* Compact Ornate 3-Row Brown Wooden Rack (all 3 rows visible) */}
      <div className="brown-wood-rack-frame relative rounded-2xl p-[3px]">
        <div className="brown-wood-rack relative rounded-[13px] p-1 pb-2.5">
          <div className="space-y-1">
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="grid grid-cols-8 gap-[3px] rounded-lg bg-black/26 p-[3px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.72)]"
              >
                {Array.from({ length: 8 }).map((_, col) => {
                  const idx = row * 8 + col;
                  const tile = slots[idx];
                  const isSource = drag?.fromIndex === idx;
                  const isHover =
                    (drag !== null && drag.hoverSlot === idx) ||
                    externalHoverSlot === idx;
                  const meld = meldHighlights[idx];
                  const meldBarClass = meld
                    ? meld.groupId % 2 === 1
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.95)]'
                      : 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.95)]'
                    : '';
                  const meldRingClass = meld
                    ? meld.groupId % 2 === 1
                      ? 'ring-[1.5px] ring-emerald-400/90'
                      : 'ring-[1.5px] ring-sky-400/90'
                    : '';

                  return (
                    <div
                      key={idx}
                      ref={(el) => {
                        if (rackSlotRefs.current) {
                          rackSlotRefs.current[idx] = el;
                        }
                      }}
                      className={`relative h-[40px] sm:h-[44px] rounded-[6px] flex items-center justify-center ${
                        isHover
                          ? 'brown-rack-slot-hover'
                          : tile
                          ? `bg-transparent ${meldRingClass}`
                          : 'brown-rack-slot'
                      }`}
                    >
                      {meld && tile && (
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute bottom-0 h-[3px] z-20 ${meldBarClass} ${
                            meld.start ? 'left-0.5 rounded-l-full' : '-left-[2px]'
                          } ${
                            meld.end ? 'right-0.5 rounded-r-full' : '-right-[2px]'
                          }`}
                        />
                      )}
                      {tile ? (
                        <div
                          onPointerDown={(e) => startDrag(idx, e)}
                          className={`w-full h-full touch-none cursor-grab active:cursor-grabbing pb-[2px] ${
                            isSource ? 'opacity-25' : 'opacity-100'
                          }`}
                        >
                          <BlackOkeyTile tile={tile} variant="black" size="rack" />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Engraved Gold "OKEY" Plaque */}
          <div className="pointer-events-none absolute -bottom-[2px] left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-t-lg bg-gradient-to-b from-[#3d1d0c] to-[#231006] border-t border-x border-amber-300/80 px-3 py-[2px] shadow-md">
            <Crown className="w-2.5 h-2.5 text-amber-300 fill-amber-400" />
            <span className="gold-title-glow font-display text-[10px] font-extrabold tracking-widest leading-none">
              OKEY
            </span>
            <Crown className="w-2.5 h-2.5 text-amber-300 fill-amber-400" />
          </div>
        </div>
      </div>

      {/* Floating Black Tile during Drag (direct GPU translate3d directly under finger) */}
      {drag && (
        <div
          ref={setFloatingRef}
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
          <BlackOkeyTile tile={drag.tile} variant="black" size="rack" />
        </div>
      )}
    </section>
  );
}
