import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Crown, Play, Sparkles, UserPlus } from 'lucide-react';
import avatarElif from '../assets/images/avatar_elif_1798725640190.jpg';
import {
  playChimeSound,
  playCountdownTickSound,
  waitForSpeechIdle,
} from '../utils/audio';
import {
  FLOW_COUNTDOWN_NUMBERS,
  getCountdownWord,
  PLAYER_FLOW_COPY,
  speakFlowLine,
} from '../utils/playerFlow';
import { INITIAL_PLAYERS } from '../utils/okeyLogic';

export type WaitingSeatId = 'elif' | 'baran' | 'zeynep' | 'sen';

export interface WaitingRosterSlot {
  id: WaitingSeatId;
  name: string;
  avatarUrl?: string;
}

interface WaitingRoomTableProps {
  tableRoster?: WaitingRosterSlot[];
  championSeatId?: WaitingSeatId | null;
  playWithBots?: boolean;
  isAdminUnlocked?: boolean;
  requiredPlayers?: number;
  onAdminEnableBots?: () => void;
  onAdminStartGame?: () => void;
  onCountdownFinish: () => void;
}

interface WaitingSeatConfig {
  id: WaitingSeatId;
  name: string;
  avatarUrl: string;
  ringGradient: string;
  ringGlow: string;
  chairBg: string;
  chairBorder: string;
  pillBorder: string;
  burstColor: string;
  emptyIconColor: string;
  positionClass: string;
  sizeClass: string;
  crowned?: boolean;
}

const WAITING_SEATS: WaitingSeatConfig[] = [
  {
    id: 'elif',
    name: 'Elif',
    avatarUrl: avatarElif,
    ringGradient: 'from-sky-200 via-sky-500 to-blue-700',
    ringGlow: 'shadow-[0_0_24px_rgba(56,189,248,0.88),0_6px_16px_rgba(0,0,0,0.7)]',
    chairBg: 'from-sky-900/85 via-blue-950/90 to-slate-950/95',
    chairBorder: 'border-sky-300/65',
    pillBorder: 'border-sky-400/80',
    burstColor: 'border-sky-300 shadow-[0_0_26px_rgba(56,189,248,0.95)]',
    emptyIconColor: 'text-sky-300/80',
    positionClass: '-top-[30px] left-1/2 -translate-x-1/2',
    sizeClass: 'w-[60px] h-[60px] sm:w-[64px] sm:h-[64px]',
  },
  {
    id: 'baran',
    name: 'Baran',
    avatarUrl: INITIAL_PLAYERS.baran.avatarUrl,
    ringGradient: 'from-pink-200 via-fuchsia-500 to-purple-700',
    ringGlow: 'shadow-[0_0_24px_rgba(244,114,182,0.88),0_6px_16px_rgba(0,0,0,0.7)]',
    chairBg: 'from-fuchsia-900/85 via-purple-950/90 to-slate-950/95',
    chairBorder: 'border-pink-300/65',
    pillBorder: 'border-pink-400/80',
    burstColor: 'border-pink-300 shadow-[0_0_26px_rgba(244,114,182,0.95)]',
    emptyIconColor: 'text-pink-300/80',
    positionClass: 'top-1/2 -translate-y-1/2 -left-[2px]',
    sizeClass: 'w-[60px] h-[60px] sm:w-[64px] sm:h-[64px]',
  },
  {
    id: 'zeynep',
    name: 'Zeynep',
    avatarUrl: INITIAL_PLAYERS.zeynep.avatarUrl,
    ringGradient: 'from-emerald-200 via-emerald-500 to-green-700',
    ringGlow: 'shadow-[0_0_24px_rgba(52,211,153,0.88),0_6px_16px_rgba(0,0,0,0.7)]',
    chairBg: 'from-emerald-900/85 via-green-950/90 to-slate-950/95',
    chairBorder: 'border-emerald-300/65',
    pillBorder: 'border-emerald-400/80',
    burstColor: 'border-emerald-300 shadow-[0_0_26px_rgba(52,211,153,0.95)]',
    emptyIconColor: 'text-emerald-300/80',
    positionClass: 'top-1/2 -translate-y-1/2 -right-[2px]',
    sizeClass: 'w-[60px] h-[60px] sm:w-[64px] sm:h-[64px]',
  },
  {
    id: 'sen',
    name: 'Sen',
    avatarUrl: INITIAL_PLAYERS.sen.avatarUrl,
    ringGradient: 'from-yellow-200 via-amber-400 to-orange-600',
    ringGlow: 'shadow-[0_0_28px_rgba(251,191,36,0.92),0_6px_18px_rgba(0,0,0,0.75)]',
    chairBg: 'from-amber-800/85 via-orange-950/90 to-stone-950/95',
    chairBorder: 'border-amber-300/75',
    pillBorder: 'border-amber-300/90',
    burstColor: 'border-amber-200 shadow-[0_0_30px_rgba(251,191,36,0.98)]',
    emptyIconColor: 'text-amber-300/80',
    positionClass: '-bottom-[32px] left-1/2 -translate-x-1/2',
    sizeClass: 'w-[68px] h-[68px] sm:w-[72px] sm:h-[72px]',
    crowned: true,
  },
];

const SPARKLE_SPOTS = [
  { top: '-12px', left: '16%', size: 'w-3 h-3', dur: '2.4s', delay: '0s' },
  { top: '8%', right: '14%', size: 'w-3.5 h-3.5', dur: '3.1s', delay: '0.6s' },
  { bottom: '18%', left: '12%', size: 'w-2.5 h-2.5', dur: '2.7s', delay: '1.1s' },
  { bottom: '10%', right: '17%', size: 'w-3 h-3', dur: '2.9s', delay: '0.3s' },
  { top: '34%', left: '22%', size: 'w-2 h-2', dur: '2.2s', delay: '0.9s' },
  { top: '28%', right: '24%', size: 'w-2 h-2', dur: '2.6s', delay: '1.4s' },
];

export function WaitingRoomTable({
  tableRoster,
  championSeatId = null,
  playWithBots = false,
  isAdminUnlocked = false,
  requiredPlayers = 4,
  onAdminEnableBots,
  onAdminStartGame,
  onCountdownFinish,
}: WaitingRoomTableProps) {
  // Seats start empty ("Boş Masa") except Sen who just verified code
  const [seated, setSeated] = useState<Record<WaitingSeatId, boolean>>(() => ({
    elif: championSeatId === 'elif',
    baran: championSeatId === 'baran',
    zeynep: championSeatId === 'zeynep',
    sen: true, // You are seated since you verified code on Link page
  }));

  const [flashSeats, setFlashSeats] = useState<Record<WaitingSeatId, boolean>>({
    elif: false,
    baran: false,
    zeynep: false,
    sen: false,
  });

  const [countdown, setCountdown] = useState<number | null>(null);
  const [welcomeDone, setWelcomeDone] = useState(false);
  const [countdownActive, setCountdownActive] = useState(false);
  const timersRef = useRef<number[]>([]);
  const prevSeatedRef = useRef<Record<WaitingSeatId, boolean>>({
    elif: championSeatId === 'elif',
    baran: championSeatId === 'baran',
    zeynep: championSeatId === 'zeynep',
    sen: true,
  });
  const onCountdownFinishRef = useRef(onCountdownFinish);

  useEffect(() => {
    onCountdownFinishRef.current = onCountdownFinish;
  }, [onCountdownFinish]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  // Welcome announcement when entering waiting room; countdown CANNOT begin before it finishes
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await speakFlowLine(PLAYER_FLOW_COPY.waitingWelcome, {
        mutedDelayMs: 900,
      });
      if (!cancelled) {
        setWelcomeDone(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Preload avatars
  useEffect(() => {
    WAITING_SEATS.forEach((seat) => {
      const override = tableRoster?.find((r) => r.id === seat.id);
      const src = override ? override.avatarUrl : seat.avatarUrl;
      if (src && typeof window !== 'undefined') {
        const img = new window.Image();
        img.src = src;
      }
    });
  }, [tableRoster]);

  // Shared seat-arrival announcement & glow burst whenever a new opponent takes a seat
  useEffect(() => {
    const prev = prevSeatedRef.current;
    const newlyJoined: WaitingSeatId[] = [];
    (['elif', 'baran', 'zeynep'] as WaitingSeatId[]).forEach((seatId) => {
      if (!prev[seatId] && seated[seatId]) {
        newlyJoined.push(seatId);
      }
    });
    prevSeatedRef.current = { ...seated };

    if (newlyJoined.length === 0) return;
    playChimeSound();
    newlyJoined.forEach((seatId) => {
      setFlashSeats((cur) => ({ ...cur, [seatId]: true }));
      const t = window.setTimeout(() => {
        setFlashSeats((cur) => ({ ...cur, [seatId]: false }));
      }, 750);
      timersRef.current.push(t);

      const seatCfg = WAITING_SEATS.find((s) => s.id === seatId);
      const rosterMatch = tableRoster?.find((r) => r.id === seatId);
      const displayName = rosterMatch?.name || seatCfg?.name;
      if (displayName && displayName !== 'Boş Masa') {
        void speakFlowLine(PLAYER_FLOW_COPY.waitingSeatJoined(displayName), {
          mutedDelayMs: 700,
        });
      }
    });
  }, [seated, tableRoster]);

  // Bots NEVER auto-seat themselves. Only seat bots if owner explicitly clicked "Botlarla Oyna".
  useEffect(() => {
    clearTimers();
    const isRealRosterSeat = (seatId: WaitingSeatId) => {
      const match = tableRoster?.find((r) => r.id === seatId);
      return Boolean(match && match.name && match.name !== 'Boş Masa');
    };

    if (!playWithBots) {
      const nextElif = championSeatId === 'elif' || isRealRosterSeat('elif');
      const nextBaran = championSeatId === 'baran' || isRealRosterSeat('baran');
      const nextZeynep = championSeatId === 'zeynep' || isRealRosterSeat('zeynep');
      setSeated((prev) => {
        if (
          prev.elif === nextElif &&
          prev.baran === nextBaran &&
          prev.zeynep === nextZeynep &&
          prev.sen === true
        ) {
          return prev;
        }
        return {
          elif: nextElif,
          baran: nextBaran,
          zeynep: nextZeynep,
          sen: true,
        };
      });
      return;
    }

    if (playWithBots) {
      setSeated((prev) => {
        if (prev.elif && prev.baran && prev.zeynep && prev.sen) return prev;
        return {
          elif: true,
          baran: true,
          zeynep: true,
          sen: true,
        };
      });
    }

    return () => clearTimers();
  }, [playWithBots, championSeatId, tableRoster, clearTimers]);

  const seatedCount = (['elif', 'baran', 'zeynep', 'sen'] as WaitingSeatId[]).filter(
    (id) => seated[id]
  ).length;

  // When welcome speech is complete AND requiredPlayers (default 4) are seated, start sequential countdown
  useEffect(() => {
    if (!welcomeDone || countdownActive) return;
    if (seatedCount < Math.max(1, Math.min(4, requiredPlayers))) return;
    clearTimers();
    setCountdownActive(true);
  }, [welcomeDone, seatedCount, countdownActive, requiredPlayers, clearTimers]);

  // Sequential async countdown: wait for speech -> Oyun başlıyor -> 9 -> 8 -> 7 -> start game right after 7 finishes
  useEffect(() => {
    if (!countdownActive) return;
    let cancelled = false;

    (async () => {
      await waitForSpeechIdle();
      if (cancelled) return;

      await speakFlowLine(PLAYER_FLOW_COPY.gameStarting, { mutedDelayMs: 700 });
      if (cancelled) return;

      for (const num of FLOW_COUNTDOWN_NUMBERS) {
        if (cancelled) return;
        setCountdown(num);
        if (num <= 7) {
          playChimeSound();
        } else {
          playCountdownTickSound(num);
        }
        const word = getCountdownWord(num);
        if (word) {
          await speakFlowLine(word, { mutedDelayMs: 900 });
        }
      }

      if (!cancelled) {
        onCountdownFinishRef.current();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [countdownActive]);

  return (
    <section
      aria-label="Bekleme Ekranı"
      data-welcome-done={welcomeDone ? 'true' : 'false'}
      data-seated-count={String(seatedCount)}
      className="flex-1 flex flex-col items-center justify-between px-1.5 pt-8 pb-8 select-none animate-soft-pop"
    >
      {/* MODERN LUXURY GLOSSY RED OVAL TABLE WITH GLOWING GOLD RIM & PEDESTAL */}
      <div className="relative w-full my-auto pt-9 pb-14">
        {/* Soft golden floor reflection pool beneath the pedestal */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-[10px] left-1/2 -translate-x-1/2 w-[78%] h-[36px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.42)_0%,rgba(234,179,8,0.18)_42%,transparent_75%)] blur-[4px] z-0"
        />

        {/* Sculpted gold table base plate */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[2px] left-1/2 -translate-x-1/2 w-[54%] h-[20px] rounded-[999px] bg-gradient-to-b from-[#fff2b2] via-[#cc9220] to-[#4f2f03] border border-amber-200/80 shadow-[0_8px_22px_rgba(0,0,0,0.88),0_0_24px_rgba(251,191,36,0.42)] z-0"
        />

        {/* Tapered luxury gold pedestal column */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[14px] left-1/2 -translate-x-1/2 w-[52px] h-[36px] rounded-b-lg bg-gradient-to-r from-[#593504] via-[#ffe891] to-[#6a4105] border-x border-amber-200/65 shadow-[inset_0_-8px_12px_rgba(52,26,2,0.75)] z-0"
        />

        {/* Sculpted curved gold under-lip skirt beneath oval table */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[38px] left-1/2 -translate-x-1/2 w-[88%] h-[34px] rounded-b-[999px] bg-gradient-to-b from-[#8f5e0c] via-[#4a2b04] to-[#1a0d01] border-x-2 border-b-2 border-amber-300/75 shadow-[0_14px_26px_rgba(0,0,0,0.86),inset_0_3px_10px_rgba(255,226,140,0.28)] z-0"
        />

        {/* Golden sparkles around the table */}
        {SPARKLE_SPOTS.map((s, idx) => (
          <Sparkles
            key={idx}
            aria-hidden="true"
            className={`pointer-events-none absolute z-20 text-amber-200 drop-shadow-[0_0_8px_rgba(253,224,71,0.95)] table-sparkle ${s.size}`}
            style={
              {
                top: s.top,
                left: s.left,
                right: s.right,
                bottom: s.bottom,
                '--sdur': s.dur,
                '--sdelay': s.delay,
              } as React.CSSProperties
            }
          />
        ))}

        {/* BIG GLOSSY RED OVAL TABLE WITH GLOWING GOLD RIM */}
        <div className="oval-gold-rim relative z-10 w-full h-[218px] sm:h-[230px] rounded-[999px] p-[11px] shadow-[0_0_56px_rgba(251,191,36,0.44),0_22px_40px_rgba(0,0,0,0.85)]">
          <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/75 flex items-center justify-center px-12 overflow-hidden">
            {/* Double concentric gold filigree lines inside oval */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[6px] rounded-[999px] border border-amber-300/55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[10px] rounded-[999px] border border-dashed border-amber-200/32"
            />
            {/* Glossy glass light reflection */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[12%] top-[4%] h-[42%] rounded-full bg-gradient-to-b from-white/20 via-rose-200/10 to-transparent blur-[2px]"
            />
            {/* Subtle gold diamond accents */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[24px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-amber-300/65 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-[24px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-amber-300/65 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
            />

            {countdown === null ? (
              <div className="relative z-10 rounded-2xl bg-black/45 backdrop-blur-[3px] border border-amber-300/65 px-4 py-2.5 shadow-[0_6px_22px_rgba(0,0,0,0.6)]">
                <p className="gold-title-glow text-center font-display text-[16px] sm:text-[18px] font-extrabold leading-snug tracking-wide">
                  Boş Masa · Rakip oyuncu bekleniyor
                </p>
                <p className="mt-1 text-center text-[11px] font-bold text-amber-200/80">
                  {playWithBots
                    ? 'Bot oyuncular masaya oturuyor...'
                    : 'Gerçek oyuncular bekleniyor...'}
                </p>
              </div>
            ) : (
              <span
                key={countdown}
                className="relative z-10 gold-title-glow font-display text-[96px] font-extrabold leading-none tabular-nums animate-soft-pop"
              >
                {countdown}
              </span>
            )}
          </div>
        </div>

        {/* 4 LUXURY SEATS: Top Elif | Left Baran | Right Zeynep | Bottom Sen */}
        {WAITING_SEATS.map((seat) => {
          const isSeated = seated[seat.id];
          const isFlashing = flashSeats[seat.id];
          const rosterMatch = tableRoster?.find((r) => r.id === seat.id);
          const displayName = rosterMatch?.name || seat.name;
          const displayAvatar = rosterMatch ? rosterMatch.avatarUrl : seat.avatarUrl;
          const showCrown =
            isSeated &&
            (championSeatId ? championSeatId === seat.id : Boolean(seat.crowned));

          return (
            <div
              key={seat.id}
              className={`absolute ${seat.positionClass} z-30 flex flex-col items-center`}
            >
              {/* Velvet armchair backrest */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -inset-x-[8px] -top-[6px] bottom-[16px] rounded-t-[26px] rounded-b-[16px] bg-gradient-to-b ${seat.chairBg} border ${seat.chairBorder} shadow-[0_8px_18px_rgba(0,0,0,0.72)] -z-10 ${
                  isSeated ? 'opacity-100' : 'opacity-65'
                }`}
              />

              {/* Crown above champion/Sen */}
              {showCrown && (
                <Crown
                  className="w-5 h-5 text-amber-300 fill-amber-400 drop-shadow-[0_2px_8px_rgba(250,204,21,0.95)] -mb-1.5 z-30"
                  strokeWidth={2.2}
                />
              )}

              {/* Avatar container with arrival burst ring */}
              <div className="relative flex items-center justify-center">
                {isFlashing && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 rounded-full border-[3px] ${seat.burstColor} seat-arrive-burst z-40`}
                  />
                )}

                {isSeated ? (
                  <div
                    className={`${seat.sizeClass} rounded-full p-[3px] bg-gradient-to-br ${seat.ringGradient} ${seat.ringGlow} animate-soft-pop`}
                  >
                    <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border border-white/65 flex items-center justify-center">
                      <span className="font-display text-[20px] font-extrabold text-amber-200 select-none">
                        {displayName.charAt(0).toUpperCase()}
                      </span>
                      {displayAvatar && (
                        <img
                          src={displayAvatar}
                          alt={displayName}
                          loading="eager"
                          className="absolute inset-0 w-full h-full object-cover object-center block"
                        />
                      )}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`${seat.sizeClass} rounded-full border-2 border-dashed ${seat.chairBorder} bg-black/58 backdrop-blur-sm flex flex-col items-center justify-center shadow-[inset_0_2px_10px_rgba(0,0,0,0.8)]`}
                  >
                    <UserPlus className={`w-5 h-5 ${seat.emptyIconColor}`} />
                  </div>
                )}
              </div>

              {/* Sleek black pill nameplate below avatar */}
              <span
                className={`mt-1 rounded-full bg-black/90 border ${
                  isSeated ? seat.pillBorder : 'border-white/25'
                } px-3 py-[2px] text-[11px] font-extrabold leading-tight shadow-[0_4px_10px_rgba(0,0,0,0.8)] whitespace-nowrap ${
                  isSeated ? 'text-white' : 'text-amber-200/80'
                }`}
              >
                {isSeated ? displayName : 'Boş Masa'}
              </span>
            </div>
          );
        })}
      </div>

      {/* OWNER-ONLY (1996) BOT TEST CONTROLS IN WAITING ROOM */}
      {isAdminUnlocked && (
        <div className="mt-2 flex items-center justify-center gap-2 z-40">
          {!playWithBots && onAdminEnableBots && (
            <button
              type="button"
              onClick={onAdminEnableBots}
              className="rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/75 px-3.5 py-2 text-[12px] font-extrabold text-amber-200 flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Bot className="w-4 h-4 shrink-0" />
              <span>Botları Masaya Getir</span>
            </button>
          )}
          {playWithBots && onAdminStartGame && (
            <button
              type="button"
              onClick={onAdminStartGame}
              className="rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 hover:brightness-110 border border-emerald-200/80 px-4 py-2 text-[12.5px] font-extrabold text-white flex items-center gap-1.5 cursor-pointer shadow-[0_6px_18px_rgba(16,185,129,0.45)]"
            >
              <Play className="w-3.5 h-3.5 fill-white shrink-0" />
              <span>Oyuna Başla</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
