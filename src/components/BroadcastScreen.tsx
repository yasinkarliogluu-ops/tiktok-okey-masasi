import { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  Gift,
  Heart,
  MessageCircle,
  Radio,
  RotateCcw,
  Sparkles,
  Trophy,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  AdminSettings,
  DiscardBoxMap,
  PlayerId,
  PlayerInfo,
  Tile,
} from '../types/okey';
import {
  clearSpeechQueue,
  playChimeSound,
  playCountdownTickSound,
  playTileClickSound,
  setVoiceEnabled,
  speakTurkishAsync,
  unlockAudioAndSpeech,
  waitForSpeechIdle,
} from '../utils/audio';
import {
  FLOW_COUNTDOWN_NUMBERS,
  getCountdownWord,
  PLAYER_FLOW_COPY,
  speakFlowLine,
} from '../utils/playerFlow';
import { GameTable } from './GameTable';
import { WaitingSeatId } from './WaitingRoomTable';

export interface SeatedBroadcastPlayer {
  seatId: WaitingSeatId;
  key?: string;
  name: string;
  avatarUrl: string;
  likes?: number;
  votes?: number;
  verified?: boolean;
  joinedWaiting?: boolean;
  joinedAt: number;
}

export interface LikeLeaderboardItem {
  key: string;
  name: string;
  avatarUrl: string;
  likes: number;
}

export interface VoteLeaderboardItem {
  seatId: WaitingSeatId;
  key: string;
  name: string;
  avatarUrl: string;
  votes: number;
}

export interface StreamBubbleEvent {
  id: string;
  type: 'comment' | 'like' | 'gift';
  author: string;
  text: string;
  avatarUrl: string | null;
  count?: number;
  createdAt: number;
}

interface BroadcastScreenProps {
  activeCode: string;
  settings: AdminSettings;
  winner: PlayerInfo | null;
  onCodeIssued: (code: string) => void;
  onSeatedPlayersSync: (seated: SeatedBroadcastPlayer[]) => void;
  onStartBroadcastMatch: () => void;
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
}

interface BroadcastSeatStyle {
  id: WaitingSeatId;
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

const BROADCAST_SEATS: BroadcastSeatStyle[] = [
  {
    id: 'elif',
    ringGradient: 'from-sky-200 via-sky-500 to-blue-700',
    ringGlow:
      'shadow-[0_0_24px_rgba(56,189,248,0.88),0_6px_16px_rgba(0,0,0,0.7)]',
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
    ringGradient: 'from-pink-200 via-fuchsia-500 to-purple-700',
    ringGlow:
      'shadow-[0_0_24px_rgba(244,114,182,0.88),0_6px_16px_rgba(0,0,0,0.7)]',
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
    ringGradient: 'from-emerald-200 via-emerald-500 to-green-700',
    ringGlow:
      'shadow-[0_0_24px_rgba(52,211,153,0.88),0_6px_16px_rgba(0,0,0,0.7)]',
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
    ringGradient: 'from-yellow-200 via-amber-400 to-orange-600',
    ringGlow:
      'shadow-[0_0_28px_rgba(251,191,36,0.92),0_6px_18px_rgba(0,0,0,0.75)]',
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

const BROADCAST_CODE_PROMPT =
  'Profil sayfamdan linki tıklayarak çıkan kodu kopyalayın, yayına yorum olarak yazın. 1 dakika süreniz var.';

export function BroadcastScreen({
  activeCode,
  settings,
  winner,
  onCodeIssued,
  onSeatedPlayersSync,
  onStartBroadcastMatch,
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
}: BroadcastScreenProps) {
  const [usernameInput, setUsernameInput] = useState('');
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectedUsername, setConnectedUsername] = useState('');
  const [streamError, setStreamError] = useState<string | null>(null);

  const [streamEvents, setStreamEvents] = useState<StreamBubbleEvent[]>([]);
  const [seatedPlayers, setSeatedPlayers] = useState<SeatedBroadcastPlayer[]>([]);
  const [likeLeaderboard, setLikeLeaderboard] = useState<LikeLeaderboardItem[]>(
    []
  );
  const [voteLeaderboard, setVoteLeaderboard] = useState<VoteLeaderboardItem[]>(
    []
  );
  const [flashSeats, setFlashSeats] = useState<Record<WaitingSeatId, boolean>>({
    elif: false,
    baran: false,
    zeynep: false,
    sen: false,
  });

  const [secondsLeft, setSecondsLeft] = useState(() =>
    Math.max(0, settings.countdownSeconds - 1)
  );
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isCountdownSequence, setIsCountdownSequence] = useState(false);
  const [showLiveGame, setShowLiveGame] = useState(false);

  const [roundTimerActive, setRoundTimerActive] = useState(false);

  const prevSeatedIdsRef = useRef<Set<WaitingSeatId>>(new Set());
  const lastAnnouncementIdRef = useRef<number | null>(null);
  const activeAnnouncementIdRef = useRef<number | null>(null);
  const announcingRef = useRef(false);
  const mountedRef = useRef(true);
  const countdownStartedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const activeCodeRef = useRef(activeCode);
  const settingsRef = useRef(settings);
  const onCodeIssuedRef = useRef(onCodeIssued);
  const onSeatedSyncRef = useRef(onSeatedPlayersSync);
  const onStartMatchRef = useRef(onStartBroadcastMatch);

  useEffect(() => {
    activeCodeRef.current = activeCode;
  }, [activeCode]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    onCodeIssuedRef.current = onCodeIssued;
  }, [onCodeIssued]);

  useEffect(() => {
    onSeatedSyncRef.current = onSeatedPlayersSync;
  }, [onSeatedPlayersSync]);

  useEffect(() => {
    onStartMatchRef.current = onStartBroadcastMatch;
  }, [onStartBroadcastMatch]);

  const issueFreshCodeQuietly = useCallback(() => {
    fetch('/api/code/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forceNew: true }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { code?: string } | null) => {
        if (data?.code) {
          onCodeIssuedRef.current(data.code);
        }
      })
      .catch(() => {});
  }, []);

  // BroadcastScreen stays synced with the real code issued on the server by LinkScreen;
  // it does NOT overwrite a player's active code simply by mounting.

  // Poll server for TikTok stream state, invited candidate announcements, live votes, round countdown & replacements
  useEffect(() => {
    let cancelled = false;

    const runAnnouncementSequence = async (
      announcementId: number,
      names: string[]
    ) => {
      if (announcingRef.current || names.length === 0) return;
      announcingRef.current = true;
      activeAnnouncementIdRef.current = announcementId;
      try {
        await waitForSpeechIdle();
        if (
          cancelled ||
          !mountedRef.current ||
          activeAnnouncementIdRef.current !== announcementId
        ) {
          return;
        }
        for (const name of names) {
          if (
            cancelled ||
            !mountedRef.current ||
            activeAnnouncementIdRef.current !== announcementId
          ) {
            return;
          }
          await speakTurkishAsync(name, { mutedDelayMs: 650 });
        }
        if (
          cancelled ||
          !mountedRef.current ||
          activeAnnouncementIdRef.current !== announcementId
        ) {
          return;
        }
        await speakTurkishAsync(BROADCAST_CODE_PROMPT, { mutedDelayMs: 1200 });
        if (
          cancelled ||
          !mountedRef.current ||
          activeAnnouncementIdRef.current !== announcementId
        ) {
          return;
        }
        // Start the 59-58-57 countdown ONLY after speech completely finishes
        await fetch('/api/broadcast/start-round-timer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ announcementId }),
        }).catch(() => {});
      } finally {
        if (activeAnnouncementIdRef.current === announcementId) {
          announcingRef.current = false;
        }
      }
    };

    const pollStream = async () => {
      try {
        const res = await fetch('/api/tiktok/stream-state');
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          connected?: boolean;
          connecting?: boolean;
          username?: string;
          error?: string | null;
          events?: StreamBubbleEvent[];
          seatedPlayers?: SeatedBroadcastPlayer[];
          likeLeaderboard?: LikeLeaderboardItem[];
          voteLeaderboard?: VoteLeaderboardItem[];
          roundSecondsLeft?: number;
          roundTimerActive?: boolean;
          announcementEvent?: { id: number; names: string[] } | null;
          allJoinedWaiting?: boolean;
          latestActiveCode?: string | null;
        };
        if (cancelled) return;

        if (
          data.latestActiveCode &&
          data.latestActiveCode !== activeCodeRef.current
        ) {
          onCodeIssuedRef.current(data.latestActiveCode);
        }

        setConnected(Boolean(data.connected));
        setConnecting(Boolean(data.connecting));
        if (data.username) {
          setConnectedUsername(data.username);
        }
        if (data.error) {
          setStreamError(data.error);
        } else if (data.connected) {
          setStreamError(null);
        }
        if (Array.isArray(data.events)) {
          setStreamEvents(data.events);
        }
        if (Array.isArray(data.likeLeaderboard)) {
          setLikeLeaderboard(data.likeLeaderboard);
        }
        if (Array.isArray(data.voteLeaderboard)) {
          setVoteLeaderboard(data.voteLeaderboard);
        }

        const nextSeated = Array.isArray(data.seatedPlayers)
          ? data.seatedPlayers.filter((p) => p.verified && p.joinedWaiting)
          : [];
        const prevIds = prevSeatedIdsRef.current;
        const newlySeated = nextSeated.filter((p) => !prevIds.has(p.seatId));

        if (newlySeated.length > 0) {
          playChimeSound();
          newlySeated.forEach((p) => {
            setFlashSeats((prev) => ({ ...prev, [p.seatId]: true }));
            window.setTimeout(() => {
              setFlashSeats((prev) => ({ ...prev, [p.seatId]: false }));
            }, 750);
          });
        }

        prevSeatedIdsRef.current = new Set(nextSeated.map((p) => p.seatId));
        setSeatedPlayers(nextSeated);
        onSeatedSyncRef.current(nextSeated);

        const isTimerActive = Boolean(data.roundTimerActive);
        setRoundTimerActive(isTimerActive);

        if (typeof data.roundSecondsLeft === 'number') {
          const maxDisp = Math.max(0, settingsRef.current.countdownSeconds - 1);
          const disp =
            !isTimerActive ||
            data.roundSecondsLeft >= settingsRef.current.countdownSeconds
              ? maxDisp
              : data.roundSecondsLeft;
          setSecondsLeft(disp);
        }

        if (
          data.announcementEvent &&
          data.announcementEvent.names.length > 0 &&
          data.announcementEvent.id !== lastAnnouncementIdRef.current &&
          !announcingRef.current &&
          !showLiveGame &&
          !isCountdownSequence
        ) {
          lastAnnouncementIdRef.current = data.announcementEvent.id;
          void runAnnouncementSequence(
            data.announcementEvent.id,
            data.announcementEvent.names
          );
        }

        if (data.allJoinedWaiting && !showLiveGame && !countdownStartedRef.current) {
          countdownStartedRef.current = true;
          setIsCountdownSequence(true);
        }
      } catch {
        // ignore transient polling failure
      }
    };

    pollStream();
    const interval = window.setInterval(pollStream, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [showLiveGame, isCountdownSequence]);

  // Sequential async countdown: Oyun başlıyor -> 9 -> 8 -> 7 -> launch GameTable after 7 finishes
  useEffect(() => {
    if (!isCountdownSequence || showLiveGame) return;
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

      if (cancelled) return;
      setCountdown(null);
      setIsCountdownSequence(false);
      countdownStartedRef.current = false;
      onStartMatchRef.current();
      setShowLiveGame(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [isCountdownSequence, showLiveGame]);

  const handleConnectStream = async (e: React.FormEvent) => {
    e.preventDefault();
    setVoiceEnabled(true);
    unlockAudioAndSpeech();
    const cleaned = usernameInput.trim().replace(/^@+/, '');
    if (!cleaned) {
      playTileClickSound();
      setStreamError('Lütfen TikTok kullanıcı adını yazınız.');
      return;
    }

    setConnecting(true);
    setStreamError(null);
    try {
      const res = await fetch('/api/tiktok/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleaned }),
      });
      const data = (await res.json()) as {
        connected?: boolean;
        username?: string;
        error?: string;
      };
      setConnecting(false);
      if (data.connected) {
        setConnected(true);
        setConnectedUsername(data.username || cleaned);
        setStreamError(null);
        playChimeSound();
      } else {
        setConnected(false);
        setStreamError(data.error || 'Yayına bağlanılamadı.');
        playTileClickSound();
      }
    } catch {
      setConnecting(false);
      setConnected(false);
      setStreamError('Sunucuya bağlanılamadı.');
    }
  };

  const handleDisconnectStream = async () => {
    unlockAudioAndSpeech();
    try {
      await fetch('/api/tiktok/disconnect', { method: 'POST' });
    } catch {
      // ignore
    }
    setConnected(false);
    setConnecting(false);
    setStreamError(null);
  };

  const handleResetBroadcastRound = async () => {
    unlockAudioAndSpeech();
    clearSpeechQueue(true);
    try {
      await fetch('/api/tiktok/reset-seats', { method: 'POST' });
    } catch {
      // ignore
    }
    prevSeatedIdsRef.current = new Set();
    lastAnnouncementIdRef.current = null;
    activeAnnouncementIdRef.current = null;
    announcingRef.current = false;
    countdownStartedRef.current = false;
    setRoundTimerActive(false);
    setSecondsLeft(Math.max(0, settingsRef.current.countdownSeconds - 1));
    setSeatedPlayers([]);
    setLikeLeaderboard([]);
    setVoteLeaderboard([]);
    onSeatedSyncRef.current([]);
    setIsCountdownSequence(false);
    setCountdown(null);
    setShowLiveGame(false);
    issueFreshCodeQuietly();
  };

  const recentBubbles = streamEvents.slice(-3);
  const visibleSeats = BROADCAST_SEATS.slice(
    0,
    Math.max(1, Math.min(4, settings.selectedPlayerCount))
  );

  // Build "EN ÇOK OY" rows for the 4 seated players
  const voteRows: VoteLeaderboardItem[] =
    voteLeaderboard.length > 0
      ? voteLeaderboard
      : seatedPlayers
          .map((p) => ({
            seatId: p.seatId,
            key: p.key || p.seatId,
            name: p.name,
            avatarUrl: p.avatarUrl,
            votes: p.votes || 0,
          }))
          .sort((a, b) => b.votes - a.votes);

  const highestVote = voteRows.length > 0 ? voteRows[0].votes : 0;
  const topVoteLeader = voteRows.length > 0 ? voteRows[0] : null;
  const topLikers = likeLeaderboard.slice(0, 4);

  return (
    <section
      aria-label="Yayın Ekranı"
      className="flex-1 flex flex-col justify-between px-1.5 pt-1 pb-3 select-none animate-soft-pop"
    >
      {/* TIKTOK LIVE CONNECTION BAR (Owner only) */}
      <div className="mx-1 rounded-2xl bg-black/68 backdrop-blur-md border border-amber-400/55 px-2.5 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.65)]">
        <form
          onSubmit={handleConnectStream}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={usernameInput}
            onChange={(e) => {
              setUsernameInput(e.target.value);
              if (streamError) setStreamError(null);
            }}
            placeholder="TikTok kullanıcı adı (@...)"
            aria-label="TikTok kullanıcı adı"
            className="flex-1 min-w-0 h-[34px] rounded-xl bg-black/80 border border-amber-300/50 px-2.5 text-[12px] font-bold text-white placeholder:text-amber-100/45 focus:outline-none focus:border-amber-300"
          />
          {connected ? (
            <button
              type="button"
              onClick={handleDisconnectStream}
              className="shrink-0 h-[34px] rounded-xl bg-emerald-500/25 border border-emerald-400/80 px-2.5 text-[11px] font-extrabold text-emerald-200 flex items-center gap-1 cursor-pointer hover:bg-emerald-500/35"
            >
              <Wifi className="w-3.5 h-3.5 text-emerald-300" />
              <span>Bağlandı</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={connecting}
              className="shrink-0 h-[34px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-[#221102] border border-yellow-100 px-3 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer hover:brightness-110 active:scale-95 disabled:opacity-60"
            >
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>{connecting ? 'Bağlanıyor...' : 'Yayına Bağlan'}</span>
            </button>
          )}
        </form>

        {connected && connectedUsername && (
          <div className="mt-1 flex items-center justify-between text-[10.5px] font-bold text-emerald-300 px-0.5">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Bağlandı · @{connectedUsername}
            </span>
            <span className="text-amber-200/80 tabular-nums">
              {seatedPlayers.filter((p) => p.verified).length}/
              {settings.selectedPlayerCount} Hazır
            </span>
          </div>
        )}

        {streamError && (
          <div className="mt-1 flex items-center gap-1 text-[10.5px] font-bold text-rose-300 px-0.5">
            <WifiOff className="w-3 h-3 shrink-0" />
            <span>{streamError}</span>
          </div>
        )}
      </div>

      {/* ALIGNED TOP-LEFT "EN ÇOK OY" & TOP-RIGHT "BEĞENİ SIRALAMASI" */}
      <div className="mx-1 mt-1.5 grid grid-cols-2 gap-2 items-start">
        {/* TOP-LEFT: EN ÇOK OY (4 Seated Players' Live Vote Counts) */}
        <div
          aria-label="En Çok Oy Sıralaması"
          className="rounded-xl bg-black/62 backdrop-blur-md border border-amber-300/45 px-2 py-1.5 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-amber-300/25 pb-0.5 mb-1">
            <span className="text-[10px] font-extrabold tracking-wide text-amber-300">
              EN ÇOK OY
            </span>
            <Crown className="w-3 h-3 text-amber-300 shrink-0" />
          </div>
          {voteRows.length === 0 ? (
            <p className="text-[10px] font-semibold text-white/55 py-1">
              Oyuncular bekleniyor
            </p>
          ) : (
            <ul className="space-y-0.5">
              {voteRows.slice(0, 4).map((row) => {
                const isTopGold = highestVote > 0 && row.votes === highestVote;
                return (
                  <li
                    key={row.key || row.seatId}
                    className={`flex items-center justify-between gap-1 rounded px-1.5 py-[1.5px] text-[10.5px] leading-tight transition-all ${
                      isTopGold
                        ? 'bg-amber-400/25 border border-amber-300/85 text-yellow-200 font-extrabold shadow-[0_0_12px_rgba(250,204,21,0.55)]'
                        : 'text-white/90 font-semibold'
                    }`}
                  >
                    <span className="truncate">{row.name}</span>
                    <span
                      className={`shrink-0 tabular-nums font-extrabold ${
                        isTopGold ? 'text-yellow-300' : 'text-amber-200/85'
                      }`}
                    >
                      {row.votes}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* TOP-RIGHT: BEĞENİ SIRALAMASI */}
        <div
          aria-label="Beğeni Sıralaması"
          className="rounded-xl bg-black/62 backdrop-blur-md border border-rose-300/45 px-2 py-1.5 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-rose-300/25 pb-0.5 mb-1">
            <span className="text-[10px] font-extrabold tracking-wide text-rose-200">
              BEĞENİ
            </span>
            <Heart className="w-3 h-3 text-rose-400 fill-rose-400 shrink-0" />
          </div>
          {topLikers.length === 0 ? (
            <p className="text-[10px] font-semibold text-white/55 py-1">
              Beğeni bekleniyor
            </p>
          ) : (
            <ul className="space-y-0.5">
              {topLikers.map((liker, idx) => (
                <li
                  key={liker.key}
                  className="flex items-center justify-between gap-1 px-1 py-[1.5px] text-[10.5px] leading-tight text-white/90 font-semibold"
                >
                  <span className="truncate">
                    {idx + 1}. {liker.name}
                  </span>
                  <span className="shrink-0 tabular-nums font-extrabold text-rose-300">
                    ♥{liker.likes}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* COMPACT STREAM BUBBLES (Comments, Likes, Gifts) */}
      <div
        aria-label="Canlı Yayın Balonları"
        className="mx-1 mt-1 min-h-[38px] max-h-[58px] overflow-hidden flex flex-col justify-end gap-1 pointer-events-none"
      >
        {recentBubbles.map((ev) => {
          const isLike = ev.type === 'like';
          const isGift = ev.type === 'gift';
          return (
            <div
              key={ev.id}
              className={`inline-flex self-start max-w-full items-center gap-1.5 rounded-full backdrop-blur-md px-2.5 py-0.5 border shadow-md animate-soft-pop ${
                isGift
                  ? 'bg-amber-950/75 border-amber-300/80 text-yellow-100'
                  : isLike
                  ? 'bg-rose-950/70 border-rose-300/75 text-rose-100'
                  : 'bg-black/62 border-white/25 text-white'
              }`}
            >
              {isGift ? (
                <Gift className="w-3 h-3 text-amber-300 shrink-0" />
              ) : isLike ? (
                <Heart className="w-3 h-3 text-rose-400 fill-rose-400 shrink-0" />
              ) : (
                <MessageCircle className="w-3 h-3 text-sky-300 shrink-0" />
              )}
              <span className="text-[10.5px] font-extrabold text-amber-200 shrink-0 truncate max-w-[100px]">
                {ev.author}:
              </span>
              <span className="text-[10.5px] font-semibold truncate">
                {ev.text}
              </span>
            </div>
          );
        })}
      </div>

      {/* MAIN BROADCAST STAGE: WINNER SHOWCASE OR OVAL TABLE OR LIVE GAME TABLE */}
      {winner ? (
        <div className="my-auto mx-2 rounded-3xl bg-gradient-to-b from-[#2f1152]/95 to-[#140724]/95 border-2 border-amber-300 p-5 text-center shadow-[0_0_44px_rgba(250,204,21,0.48)] animate-soft-pop">
          <Trophy className="w-10 h-10 text-amber-300 mx-auto drop-shadow-[0_0_16px_rgba(250,204,21,0.95)]" />
          <p className="mt-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200">
            EN ÇOK OY BİRİNCİSİ
          </p>
          {(() => {
            const spotlightName = topVoteLeader?.name || winner.name;
            const spotlightAvatar =
              topVoteLeader?.avatarUrl || winner.avatarUrl;
            const spotlightVotes = topVoteLeader?.votes ?? 0;

            return (
              <>
                <div className="mt-3 mx-auto w-[96px] h-[96px] rounded-full p-[3px] bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-600 shadow-[0_0_32px_rgba(251,191,36,0.9)]">
                  <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border-2 border-white/80 flex items-center justify-center">
                    <span className="font-display text-[36px] font-extrabold text-amber-200 select-none">
                      {spotlightName.charAt(0).toUpperCase()}
                    </span>
                    {spotlightAvatar && (
                      <img
                        src={spotlightAvatar}
                        alt={spotlightName}
                        className="absolute inset-0 w-full h-full object-cover object-center"
                      />
                    )}
                  </div>
                </div>
                <h2 className="gold-title-glow mt-3 font-display text-[30px] font-extrabold leading-tight">
                  {spotlightName}
                </h2>
                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 border border-amber-300/80 px-4 py-1 text-[13px] font-extrabold text-yellow-200">
                  <Crown className="w-4 h-4 text-amber-300" />
                  <span>{spotlightVotes} Oy ile 1. Oldu</span>
                </div>
                <p className="mt-2.5 text-[12px] font-bold text-amber-100/85">
                  Masa Kazananı: {winner.name}
                </p>
              </>
            );
          })()}
        </div>
      ) : !showLiveGame ? (
        <div className="relative w-full my-auto pt-9 pb-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-[10px] left-1/2 -translate-x-1/2 w-[78%] h-[36px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.42)_0%,rgba(234,179,8,0.18)_42%,transparent_75%)] blur-[4px] z-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[2px] left-1/2 -translate-x-1/2 w-[54%] h-[20px] rounded-[999px] bg-gradient-to-b from-[#fff2b2] via-[#cc9220] to-[#4f2f03] border border-amber-200/80 shadow-[0_8px_22px_rgba(0,0,0,0.88),0_0_24px_rgba(251,191,36,0.42)] z-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[14px] left-1/2 -translate-x-1/2 w-[52px] h-[36px] rounded-b-lg bg-gradient-to-r from-[#593504] via-[#ffe891] to-[#6a4105] border-x border-amber-200/65 shadow-[inset_0_-8px_12px_rgba(52,26,2,0.75)] z-0"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[38px] left-1/2 -translate-x-1/2 w-[88%] h-[34px] rounded-b-[999px] bg-gradient-to-b from-[#8f5e0c] via-[#4a2b04] to-[#1a0d01] border-x-2 border-b-2 border-amber-300/75 shadow-[0_14px_26px_rgba(0,0,0,0.86),inset_0_3px_10px_rgba(255,226,140,0.28)] z-0"
          />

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
            <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/75 flex items-center justify-center px-10 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[6px] rounded-[999px] border border-amber-300/55"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[10px] rounded-[999px] border border-dashed border-amber-200/32"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-[12%] top-[4%] h-[42%] rounded-full bg-gradient-to-b from-white/20 via-rose-200/10 to-transparent blur-[2px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-[24px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-amber-300/65 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-[24px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-amber-300/65 shadow-[0_0_10px_rgba(251,191,36,0.7)]"
              />

              {countdown !== null ? (
                <span
                  key={countdown}
                  className="relative z-10 gold-title-glow font-display text-[96px] font-extrabold leading-none tabular-nums animate-soft-pop"
                >
                  {countdown}
                </span>
              ) : (
                <div className="relative z-10 flex flex-col items-center justify-center rounded-2xl bg-black/52 backdrop-blur-[3px] border border-amber-300/70 px-5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.65)]">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200/85">
                    Canlı Yayın Kodu
                  </span>
                  <span className="gold-title-glow font-display text-[44px] sm:text-[48px] font-extrabold tracking-[0.16em] leading-none tabular-nums my-0.5">
                    {activeCode}
                  </span>
                  <div
                    className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 border text-[13px] font-extrabold tabular-nums ${
                      roundTimerActive && secondsLeft <= 10
                        ? 'bg-rose-950/90 border-rose-400 text-rose-300 animate-pulse'
                        : 'bg-black/75 border-amber-300/75 text-yellow-200'
                    }`}
                  >
                    <span>Süre: {secondsLeft} sn</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* LUXURY ARMCHAIR SEATS (ONLY VERIFIED PLAYERS WHO TAPPED PROFILE) */}
          {visibleSeats.map((seat) => {
            const occupant = seatedPlayers.find(
              (p) => p.seatId === seat.id && p.verified && p.joinedWaiting
            );
            const isSeated = Boolean(occupant);
            const isFlashing = flashSeats[seat.id];

            return (
              <div
                key={seat.id}
                className={`absolute ${seat.positionClass} z-30 flex flex-col items-center`}
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -inset-x-[8px] -top-[6px] bottom-[16px] rounded-t-[26px] rounded-b-[16px] bg-gradient-to-b ${seat.chairBg} border ${seat.chairBorder} shadow-[0_8px_18px_rgba(0,0,0,0.72)] -z-10 ${
                    isSeated ? 'opacity-100' : 'opacity-65'
                  }`}
                />

                {isSeated && seat.crowned && (
                  <Crown
                    className="w-5 h-5 text-amber-300 fill-amber-400 drop-shadow-[0_2px_8px_rgba(250,204,21,0.95)] -mb-1.5 z-30"
                    strokeWidth={2.2}
                  />
                )}

                <div className="relative flex items-center justify-center">
                  {isFlashing && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 rounded-full border-[3px] ${seat.burstColor} seat-arrive-burst z-40`}
                    />
                  )}

                  {occupant ? (
                    <div
                      className={`${seat.sizeClass} rounded-full p-[3px] bg-gradient-to-br ${
                        occupant.verified
                          ? 'from-emerald-200 via-emerald-400 to-green-600 shadow-[0_0_26px_rgba(52,211,153,0.95)]'
                          : `${seat.ringGradient} ${seat.ringGlow}`
                      } animate-soft-pop`}
                    >
                      <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border border-white/65 flex items-center justify-center">
                        <span className="font-display text-[20px] font-extrabold text-amber-200 select-none">
                          {occupant.name.charAt(0).toUpperCase()}
                        </span>
                        {occupant.avatarUrl && (
                          <img
                            src={occupant.avatarUrl}
                            alt={occupant.name}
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

                  {occupant?.verified && (
                    <CheckCircle2 className="absolute -bottom-1 -right-1 w-5 h-5 text-emerald-300 fill-emerald-950 drop-shadow z-40" />
                  )}
                </div>

                <span
                  className={`mt-1 rounded-full bg-black/90 border ${
                    occupant?.verified
                      ? 'border-emerald-400 text-emerald-200'
                      : isSeated
                      ? `${seat.pillBorder} text-white`
                      : 'border-white/25 text-amber-200/80'
                  } px-3 py-[2px] text-[11px] font-extrabold leading-tight shadow-[0_4px_10px_rgba(0,0,0,0.8)] whitespace-nowrap flex items-center gap-1`}
                >
                  <span>{occupant ? occupant.name : 'Boş Masa'}</span>
                  {occupant && typeof occupant.likes === 'number' && occupant.likes > 0 && (
                    <span className="text-[9.5px] text-rose-300 tabular-nums">
                      ♥{occupant.likes}
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-center">
          <GameTable
            players={players}
            activeTurn={activeTurn}
            indicatorTile={indicatorTile}
            deckCount={deckCount}
            myTileCount={myTileCount}
            turnSecondsLeft={turnSecondsLeft}
            eliminatedPlayers={eliminatedPlayers}
            canDraw={canDraw}
            onDrawTile={onDrawTile}
            discards={discards}
            canTakeFromZeynep={canTakeFromZeynep}
            onTakeFromZeynep={onTakeFromZeynep}
            discardBoxRef={discardBoxRef}
            rackSlotRefs={rackSlotRefs}
            onZeynepDragHover={onZeynepDragHover}
            isDraggingTile={isDraggingTile}
            isDragOverDiscard={isDragOverDiscard}
          />
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={handleResetBroadcastRound}
              className="rounded-xl bg-black/75 hover:bg-amber-400/20 border border-amber-300/65 px-4 py-2 text-[12px] font-extrabold text-amber-200 flex items-center gap-1.5 cursor-pointer shadow-md"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Yeni Yayına Hazırla</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
