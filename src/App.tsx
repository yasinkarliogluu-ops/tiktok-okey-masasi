import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Crown, RotateCcw, Shield, Sparkles, Trophy, X } from 'lucide-react';
import {
  BroadcastScreen,
  SeatedBroadcastPlayer,
} from './components/BroadcastScreen';
import { ChandelierBackdrop } from './components/ChandelierBackdrop';
import { GameTable } from './components/GameTable';
import { IntroVideoModal } from './components/IntroVideoModal';
import { LinkScreen } from './components/LinkScreen';
import { OwnerSettingsScreen } from './components/OwnerSettingsScreen';
import { TransparentComments } from './components/TransparentComments';
import {
  WaitingRoomTable,
  WaitingRosterSlot,
  WaitingSeatId,
} from './components/WaitingRoomTable';
import { WoodenRack } from './components/WoodenRack';
import {
  AdminSettings,
  DiscardBoxMap,
  LiveComment,
  PlayerId,
  PlayerInfo,
  TabId,
  Tile,
  VoteEntry,
} from './types/okey';
import {
  clearSpeechQueue,
  playChimeSound,
  playTileClickSound,
  playTileDiscardSound,
  preloadVoices,
  setVoiceEnabled,
  speakCommentTurkish,
  speakTurkish,
  unlockAudioAndSpeech,
} from './utils/audio';
import { PLAYER_FLOW_COPY, speakFlowLine } from './utils/playerFlow';
import {
  BotId,
  createInitialGameData,
  getOkeyFromIndicator,
  INITIAL_PLAYERS,
  isSameFaceAsIndicator,
  isWinningHand,
  TURN_ORDER,
} from './utils/okeyLogic';

const TURN_DURATION_SECONDS = 30;

const DEFAULT_TABLE_ROSTER: WaitingRosterSlot[] = [
  { id: 'elif', name: 'Bot Ahmet', avatarUrl: INITIAL_PLAYERS.karsi.avatarUrl },
  { id: 'baran', name: 'Bot Emre', avatarUrl: INITIAL_PLAYERS.baran.avatarUrl },
  { id: 'zeynep', name: 'Bot Zeynep', avatarUrl: INITIAL_PLAYERS.zeynep.avatarUrl },
  { id: 'sen', name: INITIAL_PLAYERS.sen.name, avatarUrl: INITIAL_PLAYERS.sen.avatarUrl },
];

const EMPTY_TABLE_ROSTER: WaitingRosterSlot[] = [
  { id: 'elif', name: 'Boş Masa', avatarUrl: '' },
  { id: 'baran', name: 'Boş Masa', avatarUrl: '' },
  { id: 'zeynep', name: 'Boş Masa', avatarUrl: '' },
  { id: 'sen', name: INITIAL_PLAYERS.sen.name, avatarUrl: INITIAL_PLAYERS.sen.avatarUrl },
];

function buildPlayersFromRoster(
  roster: WaitingRosterSlot[],
  counts?: Partial<Record<PlayerId, number>>
): Record<PlayerId, PlayerInfo> {
  const bySeat = (seatId: WaitingSeatId) => roster.find((r) => r.id === seatId);
  const karsiSlot = bySeat('elif');
  const baranSlot = bySeat('baran');
  const zeynepSlot = bySeat('zeynep');
  const senSlot = bySeat('sen');

  const karsiName = karsiSlot?.name || 'Boş Masa';
  const baranName = baranSlot?.name || 'Boş Masa';
  const zeynepName = zeynepSlot?.name || 'Boş Masa';
  const senName = senSlot?.name || INITIAL_PLAYERS.sen.name;

  const isKarsiEmpty = karsiName === 'Boş Masa';
  const isBaranEmpty = baranName === 'Boş Masa';
  const isZeynepEmpty = zeynepName === 'Boş Masa';

  return {
    karsi: {
      ...INITIAL_PLAYERS.karsi,
      name: karsiName,
      initial: isKarsiEmpty ? '?' : karsiName.charAt(0).toUpperCase(),
      avatarUrl: isKarsiEmpty ? '' : (karsiSlot?.avatarUrl ?? ''),
      level: isKarsiEmpty ? 0 : INITIAL_PLAYERS.karsi.level,
      tileCount: isKarsiEmpty ? 0 : (counts?.karsi ?? INITIAL_PLAYERS.karsi.tileCount),
    },
    baran: {
      ...INITIAL_PLAYERS.baran,
      name: baranName,
      initial: isBaranEmpty ? '?' : baranName.charAt(0).toUpperCase(),
      avatarUrl: isBaranEmpty ? '' : (baranSlot?.avatarUrl ?? ''),
      level: isBaranEmpty ? 0 : INITIAL_PLAYERS.baran.level,
      tileCount: isBaranEmpty ? 0 : (counts?.baran ?? INITIAL_PLAYERS.baran.tileCount),
    },
    zeynep: {
      ...INITIAL_PLAYERS.zeynep,
      name: zeynepName,
      initial: isZeynepEmpty ? '?' : zeynepName.charAt(0).toUpperCase(),
      avatarUrl: isZeynepEmpty ? '' : (zeynepSlot?.avatarUrl ?? ''),
      level: isZeynepEmpty ? 0 : INITIAL_PLAYERS.zeynep.level,
      tileCount: isZeynepEmpty ? 0 : (counts?.zeynep ?? INITIAL_PLAYERS.zeynep.tileCount),
    },
    sen: {
      ...INITIAL_PLAYERS.sen,
      name: senName,
      initial: senName.charAt(0).toUpperCase(),
      avatarUrl: senSlot ? (senSlot.avatarUrl ?? '') : INITIAL_PLAYERS.sen.avatarUrl,
      tileCount: counts?.sen ?? INITIAL_PLAYERS.sen.tileCount,
    },
  };
}

const INITIAL_MISSED: Record<PlayerId, number> = {
  sen: 0,
  baran: 0,
  karsi: 0,
  zeynep: 0,
};

const INITIAL_ELIMINATED: Record<PlayerId, boolean> = {
  sen: false,
  baran: false,
  karsi: false,
  zeynep: false,
};

function createGameVoteEntries(
  playersMap: Record<PlayerId, PlayerInfo> = INITIAL_PLAYERS
): VoteEntry[] {
  const order: PlayerId[] = ['sen', 'zeynep', 'baran', 'karsi'];
  return order.map((pid) => ({
    id: pid,
    name: playersMap[pid].name,
    votes: 0,
  }));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function commentMentionsPlayerName(
  commentText: string,
  playerName: string
): boolean {
  const normalizedComment = commentText.toLocaleLowerCase('tr-TR');
  const full = playerName.toLocaleLowerCase('tr-TR').trim();
  const clean = full.replace(/_\d+$/, '').replace(/_/g, ' ').trim();
  const candidates = Array.from(new Set([full, clean].filter(Boolean)));
  const boundary = 'a-z0-9_çğıöşü';

  return candidates.some((candidate) => {
    const pattern = new RegExp(
      `(?:^|[^${boundary}])${escapeRegex(candidate)}(?:$|[^${boundary}])`,
      'i'
    );
    return pattern.test(normalizedComment);
  });
}

function getNextActivePlayer(
  current: PlayerId,
  eliminated: Record<PlayerId, boolean>
): PlayerId {
  const startIdx = TURN_ORDER.indexOf(current);
  for (let step = 1; step <= TURN_ORDER.length; step += 1) {
    const candidate = TURN_ORDER[(startIdx + step) % TURN_ORDER.length];
    if (!eliminated[candidate]) return candidate;
  }
  return current;
}

function getPreviousDiscardKey(bot: BotId): keyof DiscardBoxMap {
  // Turn cycle: zeynep -> sen -> baran -> karsi -> zeynep
  if (bot === 'baran') return 'bottomRight'; // Sen -> Baran
  if (bot === 'karsi') return 'topRight'; // Baran -> Kral_Okey
  return 'topLeft'; // Kral_Okey -> Zeynep
}

function getBotDiscardBoxKey(bot: BotId): keyof DiscardBoxMap {
  if (bot === 'baran') return 'topRight';
  if (bot === 'karsi') return 'topLeft';
  return 'bottomLeft';
}

function pickBotDiscardIndex(hand: Tile[]): number {
  // Prefer discarding an isolated non-okey, non-fake-okey tile
  let bestIdx = 0;
  let lowestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < hand.length; i += 1) {
    const t = hand[i];
    if (t.isOkey) continue;
    let score = t.isFakeOkey ? 20 : 0;
    for (let j = 0; j < hand.length; j += 1) {
      if (i === j) continue;
      const other = hand[j];
      if (other.isOkey) continue;
      if (other.color === t.color && Math.abs(other.value - t.value) <= 2) {
        score += 3 - Math.abs(other.value - t.value);
      }
      if (other.value === t.value && other.color !== t.color) {
        score += 2;
      }
      if (other.value === t.value && other.color === t.color) {
        score += 2;
      }
    }
    if (score < lowestScore) {
      lowestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function findWinningDiscardIndex(
  hand: Tile[],
  okeySpec: { color: Tile['color']; value: number }
): number {
  if (hand.length !== 15) return -1;
  // Prefer non-okey discard if both win, otherwise allow finishing by discarding Okey
  let okeyWinIdx = -1;
  for (let i = 0; i < hand.length; i += 1) {
    const remaining = [...hand.slice(0, i), ...hand.slice(i + 1)];
    if (isWinningHand(remaining, okeySpec)) {
      if (!hand[i].isOkey) return i;
      okeyWinIdx = i;
    }
  }
  return okeyWinIdx;
}

const INITIAL_LIVE_COMMENTS: LiveComment[] = [
  { id: 'init-1', author: 'izleyici34', text: 'Hadi Sen, bu el senin!' },
  { id: 'init-2', author: 'okeyci_ali', text: 'Güzel taşlar gelmiş' },
];

const TEST_FAKE_COMMENTS: { author: string; text: string }[] = [
  { author: 'merve_ist', text: 'Harika el geldi!' },
  { author: 'can_okey', text: 'Taşları çok güzel dizmişsin' },
  { author: 'selin_34', text: '4921' }, // Code comment: visible on screen, never spoken
  { author: 'burak07', text: 'Bu el kesin senin!' },
  { author: 'ayse.k', text: 'Çok şık masa olmuş' },
  { author: 'kerem_tv', text: '7315' }, // Code comment: visible on screen, never spoken
  { author: 'derya_x', text: 'Zeynep dikkat et!' },
];

function isCodeComment(text: string): boolean {
  return /\b\d{4}\b/.test(text);
}

function formatTurnAnnouncement(rawName: string): string {
  // Clean handle suffixes/underscores for natural Turkish pronunciation (e.g. Baran_07 -> Baran, Kral_Okey -> Kral Okey)
  const spokenName = (rawName || '').replace(/_\d+$/, '').replace(/_/g, ' ').trim();
  if (!spokenName) return 'Sıra sende.';
  const lower = spokenName.toLocaleLowerCase('tr-TR');
  const lastChar = lower.charAt(lower.length - 1);
  const hardConsonants = 'fstkçşhp';
  const suffixStart = hardConsonants.includes(lastChar) ? 't' : 'd';

  let lastVowel = 'e';
  for (let i = lower.length - 1; i >= 0; i -= 1) {
    const ch = lower.charAt(i);
    if ('aıoueiöü'.includes(ch)) {
      lastVowel = ch;
      break;
    }
  }
  const suffixVowel = 'aıou'.includes(lastVowel) ? 'a' : 'e';
  return `Sıra ${spokenName}'${suffixStart}${suffixVowel}.`;
}

const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  codeDurationSeconds: 60,
  countdownSeconds: 60,
  selectedPlayerCount: 4,
  voiceEnabled: true,
  likeRankingEnabled: true,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('link');
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [playWithBots, setPlayWithBots] = useState(false);
  const [adminSettings, setAdminSettings] = useState<AdminSettings>(
    DEFAULT_ADMIN_SETTINGS
  );
  const [initialData] = useState(() => createInitialGameData());

  const [tableRoster, setTableRoster] =
    useState<WaitingRosterSlot[]>(EMPTY_TABLE_ROSTER);
  const [players, setPlayers] = useState<Record<PlayerId, PlayerInfo>>(() =>
    buildPlayersFromRoster(EMPTY_TABLE_ROSTER, {
      sen: initialData.rackSlots.filter(Boolean).length,
      zeynep: 0,
      baran: 0,
      karsi: 0,
    })
  );

  const [indicatorTile, setIndicatorTile] = useState<Tile>(
    initialData.indicatorTile
  );
  const [deck, setDeck] = useState<Tile[]>(initialData.deck);
  const [rackSlots, setRackSlots] = useState<(Tile | null)[]>(
    initialData.rackSlots
  );
  const [moveCount, setMoveCount] = useState(100);
  const [activeTurn, setActiveTurn] = useState<PlayerId>('sen');
  // Starting player (Sen) receives 15 tiles, so first turn must discard without drawing
  const [hasDrawnThisTurn, setHasDrawnThisTurn] = useState(true);
  const [senHasDiscardedOnce, setSenHasDiscardedOnce] = useState(false);
  const [indicatorDeclaredBy, setIndicatorDeclaredBy] = useState<string | null>(
    null
  );
  const [tableBanner, setTableBanner] = useState<string | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(TURN_DURATION_SECONDS);
  const [missedByPlayer, setMissedByPlayer] =
    useState<Record<PlayerId, number>>(INITIAL_MISSED);
  const [eliminatedPlayers, setEliminatedPlayers] =
    useState<Record<PlayerId, boolean>>(INITIAL_ELIMINATED);
  const [keptWinnerName, setKeptWinnerName] = useState<string | null>(null);
  const [keptWinnerAvatarUrl, setKeptWinnerAvatarUrl] = useState<string | null>(
    null
  );
  const [keptWinnerSeatId, setKeptWinnerSeatId] =
    useState<WaitingSeatId | null>(null);
  const [kickedLoserNames, setKickedLoserNames] = useState<string[]>([]);
  const [winner, setWinner] = useState<PlayerInfo | null>(null);
  const [isAdminWinnerPreview, setIsAdminWinnerPreview] = useState(false);
  const [finishedWithOkey, setFinishedWithOkey] = useState(false);
  const [isDrawGame, setIsDrawGame] = useState(false);
  const [drawCountdown, setDrawCountdown] = useState(30);
  const [voteEntries, setVoteEntries] = useState<VoteEntry[]>(() =>
    createGameVoteEntries(buildPlayersFromRoster(EMPTY_TABLE_ROSTER))
  );
  const gameEnded = winner !== null || isDrawGame;

  const [discards, setDiscards] = useState<DiscardBoxMap>(initialData.discards);
  const [isDraggingTile, setIsDraggingTile] = useState(false);
  const [isDragOverDiscard, setIsDragOverDiscard] = useState(false);
  const [zeynepDragHoverSlot, setZeynepDragHoverSlot] = useState<number | null>(
    null
  );
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [issuedLinkCode, setIssuedLinkCode] = useState('8472');
  const [isLinkCodeInComments, setIsLinkCodeInComments] = useState(false);
  const [introVideoOpen, setIntroVideoOpen] = useState(false);
  const [tikTokStatus, setTikTokStatus] = useState<{
    connected: boolean;
    connecting: boolean;
    username: string;
  }>({ connected: false, connecting: false, username: '' });
  const [diagnosticLogs, setDiagnosticLogs] = useState<
    {
      id: string;
      time: string;
      type: 'code_saved' | 'comment' | 'matched' | 'unmatched';
      message: string;
    }[]
  >([]);

  const issuedLinkCodeRef = useRef(issuedLinkCode);
  useEffect(() => {
    issuedLinkCodeRef.current = issuedLinkCode;
  }, [issuedLinkCode]);

  const rackRef = useRef(rackSlots);
  const deckRef = useRef(deck);
  const botHandsRef = useRef<Record<BotId, Tile[]>>(initialData.botHands);
  const botTurnCountRef = useRef<Record<BotId, number>>({
    zeynep: 0,
    baran: 0,
    karsi: 0,
  });
  const discardsRef = useRef(discards);
  const hasDrawnRef = useRef(hasDrawnThisTurn);
  const activeTurnRef = useRef(activeTurn);
  const missedByPlayerRef = useRef(missedByPlayer);
  const eliminatedRef = useRef(eliminatedPlayers);
  const lastFiveSpokenRef = useRef<string | null>(null);
  const prevTurnRef = useRef<PlayerId>('sen');
  const fakeCommentIdxRef = useRef(0);
  const discardBoxRef = useRef<HTMLDivElement | null>(null);
  const rackSlotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const turnTimersRef = useRef<number[]>([]);
  const bannerTimerRef = useRef<number | null>(null);
  const playWithBotsRef = useRef(playWithBots);
  const tableRosterRef = useRef<WaitingRosterSlot[]>(tableRoster);
  const playersRef = useRef(players);
  const indicatorRef = useRef(indicatorTile);
  const indicatorDeclaredRef = useRef<string | null>(indicatorDeclaredBy);
  const activeTabRef = useRef<TabId>(activeTab);
  const prevActiveTabRef = useRef<TabId>(activeTab);
  const lastOkeySpokenAtRef = useRef<number>(0);
  const lastTurnActivityRef = useRef<number>(Date.now());

  useEffect(() => {
    playWithBotsRef.current = playWithBots;
  }, [playWithBots]);
  useEffect(() => {
    rackRef.current = rackSlots;
  }, [rackSlots]);
  useEffect(() => {
    deckRef.current = deck;
  }, [deck]);
  useEffect(() => {
    discardsRef.current = discards;
  }, [discards]);
  useEffect(() => {
    hasDrawnRef.current = hasDrawnThisTurn;
  }, [hasDrawnThisTurn]);
  useEffect(() => {
    activeTurnRef.current = activeTurn;
  }, [activeTurn]);
  useEffect(() => {
    missedByPlayerRef.current = missedByPlayer;
  }, [missedByPlayer]);
  useEffect(() => {
    eliminatedRef.current = eliminatedPlayers;
  }, [eliminatedPlayers]);
  useEffect(() => {
    tableRosterRef.current = tableRoster;
  }, [tableRoster]);
  useEffect(() => {
    playersRef.current = players;
  }, [players]);
  useEffect(() => {
    indicatorRef.current = indicatorTile;
  }, [indicatorTile]);
  useEffect(() => {
    indicatorDeclaredRef.current = indicatorDeclaredBy;
  }, [indicatorDeclaredBy]);
  useEffect(() => {
    const prevTab = prevActiveTabRef.current;
    prevActiveTabRef.current = activeTab;
    activeTabRef.current = activeTab;
    if (activeTab === 'oyun') {
      if (prevTab !== 'oyun') {
        void speakFlowLine(PLAYER_FLOW_COPY.gameStarted, { mutedDelayMs: 800 });
        const currentActive = activeTurnRef.current;
        const playerName = playersRef.current[currentActive].name;
        void speakFlowLine(formatTurnAnnouncement(playerName), {
          mutedDelayMs: 700,
        });
        prevTurnRef.current = currentActive;
      }
      const currentPlayers = playersRef.current;
      const order: PlayerId[] = ['sen', 'zeynep', 'baran', 'karsi'];
      setVoteEntries((prev) => {
        const matchesGame =
          prev.length === 4 &&
          order.every((pid) =>
            prev.some((entry) => entry.id === pid && entry.name === currentPlayers[pid].name)
          );
        return matchesGame ? prev : createGameVoteEntries(currentPlayers);
      });
    }
  }, [activeTab]);

  // Preload Turkish female voices and load persisted owner settings from server
  useEffect(() => {
    preloadVoices();
    fetch('/api/admin/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<AdminSettings> | null) => {
        if (data && typeof data === 'object') {
          const merged = { ...DEFAULT_ADMIN_SETTINGS, ...data, voiceEnabled: true };
          setAdminSettings(merged);
          setVoiceEnabled(true);
        } else {
          setVoiceEnabled(true);
        }
      })
      .catch(() => {
        setVoiceEnabled(true);
      });
  }, []);

  const fetchTikTokStatus = useCallback(() => {
    fetch('/api/tiktok/status')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            connected?: boolean;
            connecting?: boolean;
            username?: string;
          } | null
        ) => {
          if (!data) return;
          setTikTokStatus({
            connected: Boolean(data.connected),
            connecting: Boolean(data.connecting),
            username: data.username || '',
          });
        }
      )
      .catch(() => {});
  }, []);

  const fetchAdminLogs = useCallback(() => {
    fetch('/api/admin/logs')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            logs?: {
              id: string;
              time: string;
              type: 'code_saved' | 'comment' | 'matched' | 'unmatched';
              message: string;
            }[];
          } | null
        ) => {
          if (!data || !Array.isArray(data.logs)) return;
          setDiagnosticLogs(data.logs);
        }
      )
      .catch(() => {});
  }, []);

  // Poll background TikTok listener status across all pages (visible to everyone)
  useEffect(() => {
    fetchTikTokStatus();
    const interval = window.setInterval(fetchTikTokStatus, 2000);
    return () => window.clearInterval(interval);
  }, [fetchTikTokStatus]);

  // Poll owner-only diagnostic logs ONLY when 1996 admin is unlocked
  useEffect(() => {
    if (!isAdminUnlocked) {
      setDiagnosticLogs([]);
      return;
    }
    fetchAdminLogs();
    const interval = window.setInterval(fetchAdminLogs, 1500);
    return () => window.clearInterval(interval);
  }, [isAdminUnlocked, fetchAdminLogs]);

  const showTableBanner = useCallback((message: string, durationMs = 3000) => {
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
    }
    setTableBanner(message);
    bannerTimerRef.current = window.setTimeout(() => {
      setTableBanner(null);
      bannerTimerRef.current = null;
    }, durationMs);
  }, []);

  const appendLiveComment = useCallback(
    (author: string, text: string, _interrupt = false) => {
      const id = `c-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      setComments((prev) => [...prev.slice(-14), { id, author, text }]);
      setVoteEntries((prev) =>
        prev.map((entry) =>
          commentMentionsPlayerName(text, entry.name)
            ? { ...entry, votes: entry.votes + 1 }
            : entry
        )
      );
      const currentCode = issuedLinkCodeRef.current;
      if (currentCode && new RegExp(`\\b${escapeRegex(currentCode)}\\b`).test(text)) {
        setIsLinkCodeInComments(true);
      }
      fetch('/api/tiktok/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author, text, targetCode: currentCode }),
      }).catch(() => {});
      if (!isCodeComment(text)) {
        speakCommentTurkish(`${author}, ${text}`, {
          rate: 1.0,
          pitch: 1.18,
        });
      }
    },
    []
  );

  const handleSubmitComment = useCallback(
    (text: string) => {
      appendLiveComment('Sen', text, true);
    },
    [appendLiveComment]
  );

  // Only run test fake comments if owner explicitly enabled Botlarla Oyna
  useEffect(() => {
    if (!playWithBots || activeTab !== 'oyun') return;
    const interval = window.setInterval(() => {
      const next =
        TEST_FAKE_COMMENTS[fakeCommentIdxRef.current % TEST_FAKE_COMMENTS.length];
      fakeCommentIdxRef.current += 1;
      appendLiveComment(next.author, next.text, false);
    }, 10000);
    return () => window.clearInterval(interval);
  }, [playWithBots, activeTab, appendLiveComment]);

  const clearTurnTimers = useCallback(() => {
    turnTimersRef.current.forEach((id) => window.clearTimeout(id));
    turnTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearTurnTimers();
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, [clearTurnTimers]);

  // Declare winner
  const declareWinner = useCallback(
    (playerId: PlayerId, usedOkeyToFinish = false) => {
      const winPlayer = playersRef.current[playerId];
      clearTurnTimers();
      setIsAdminWinnerPreview(false);
      setFinishedWithOkey(usedOkeyToFinish);
      setWinner(winPlayer);
      playChimeSound();
      speakTurkish(`Tebrikler! Kazanan ${winPlayer.name}.`);
    },
    [clearTurnTimers]
  );

  const triggerDrawGame = useCallback(() => {
    clearTurnTimers();
    setDrawCountdown(30);
    setIsDrawGame(true);
    playChimeSound();
  }, [clearTurnTimers]);

  // Declare Gösterge (+10 points banner when a player holds the matching indicator copy on opening round)
  const declareIndicator = useCallback(
    (playerId: PlayerId) => {
      if (indicatorDeclaredRef.current) return;
      const name = playersRef.current[playerId].name;
      indicatorDeclaredRef.current = name;
      setIndicatorDeclaredBy(name);
      playChimeSound();
      showTableBanner(`${name} gösterge yaptı! (+10 puan)`, 4200);
    },
    [showTableBanner]
  );

  // Free drag-and-drop move or swap on the 3-row brown wooden rack
  const handleMoveOrSwap = useCallback((fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    setRackSlots((prev) => {
      const copy = [...prev];
      const moving = copy[fromIndex];
      if (!moving) return prev;
      const target = copy[toIndex];
      copy[toIndex] = moving;
      copy[fromIndex] = target;
      return copy;
    });
    setMoveCount((prev) => prev + 1);
    playTileClickSound();
  }, []);

  // Draw 1 tile from center DESTE — strictly ONCE per turn (locked if not Sen's turn or eliminated)
  const handleDrawTile = useCallback(() => {
    if (
      gameEnded ||
      eliminatedRef.current.sen ||
      activeTurnRef.current !== 'sen' ||
      hasDrawnRef.current
    ) {
      return;
    }
    const currentDeck = deckRef.current;
    if (currentDeck.length === 0) {
      triggerDrawGame();
      return;
    }

    const currentCount = rackRef.current.filter(Boolean).length;
    if (currentCount >= 15) return;

    const emptyIdx = rackRef.current.findIndex((s) => s === null);
    if (emptyIdx === -1) return;

    // Lock synchronously so player cannot draw twice or also take Zeynep's discard
    hasDrawnRef.current = true;
    setHasDrawnThisTurn(true);

    const drawn = currentDeck[currentDeck.length - 1];
    deckRef.current = currentDeck.slice(0, -1);
    setDeck(deckRef.current);

    const nextRack = [...rackRef.current];
    nextRack[emptyIdx] = drawn;
    rackRef.current = nextRack;
    setRackSlots(nextRack);

    setMoveCount((prev) => prev + 1);
    if (drawn.isOkey || drawn.isFakeOkey) {
      if (activeTabRef.current === 'oyun') {
        lastOkeySpokenAtRef.current = Date.now();
        playChimeSound();
      }
    } else {
      playTileClickSound();
    }
  }, [gameEnded, triggerDrawGame]);

  // Take Zeynep's thrown tile from bottom-left box (tap or drag-and-drop onto rack)
  // Counts as the turn's 1 draw so deck/TAŞ ÇEK is locked until discarding!
  const handleTakeFromZeynep = useCallback(
    (targetSlotIndex?: number) => {
      if (
        gameEnded ||
        eliminatedRef.current.sen ||
        activeTurnRef.current !== 'sen' ||
        hasDrawnRef.current
      ) {
        return;
      }
      const thrown = discardsRef.current.bottomLeft;
      if (!thrown) return;

      const currentCount = rackRef.current.filter(Boolean).length;
      if (currentCount >= 15) return;

      const hasEmptySlot = rackRef.current.some((s) => s === null);
      if (!hasEmptySlot) return;

      hasDrawnRef.current = true;
      setHasDrawnThisTurn(true);
      setZeynepDragHoverSlot(null);

      const nextDiscards = { ...discardsRef.current, bottomLeft: null };
      discardsRef.current = nextDiscards;
      setDiscards(nextDiscards);

      const nextRack = [...rackRef.current];
      if (
        targetSlotIndex !== undefined &&
        targetSlotIndex >= 0 &&
        targetSlotIndex < 24 &&
        nextRack[targetSlotIndex] === null
      ) {
        nextRack[targetSlotIndex] = thrown;
      } else {
        const idx = nextRack.findIndex((s) => s === null);
        if (idx !== -1) nextRack[idx] = thrown;
      }
      rackRef.current = nextRack;
      setRackSlots(nextRack);

      setMoveCount((prev) => prev + 1);
      if (thrown.isOkey || thrown.isFakeOkey) {
        if (activeTabRef.current === 'oyun') {
          lastOkeySpokenAtRef.current = Date.now();
          playChimeSound();
        }
      } else {
        playTileClickSound();
      }
    },
    [gameEnded]
  );

  // Pass turn to next non-eliminated player and reset the 30-second turn ring
  const advanceToNextPlayer = useCallback(
    (fromPlayer: PlayerId, nextEliminated?: Record<PlayerId, boolean>) => {
      if (!playWithBotsRef.current) {
        // Without bots / real opponents seated, do not pass turns to empty seats
        lastFiveSpokenRef.current = null;
        setTurnSecondsLeft(TURN_DURATION_SECONDS);
        hasDrawnRef.current = false;
        setHasDrawnThisTurn(false);
        setActiveTurn('sen');
        return;
      }

      const elimMap = nextEliminated ?? eliminatedRef.current;
      const alivePlayers = TURN_ORDER.filter((p) => !elimMap[p]);
      if (alivePlayers.length <= 1) {
        if (alivePlayers.length === 1) {
          declareWinner(alivePlayers[0], false);
        }
        return;
      }

      const nextPlayer = getNextActivePlayer(fromPlayer, elimMap);
      lastFiveSpokenRef.current = null;
      lastTurnActivityRef.current = Date.now();
      setTurnSecondsLeft(TURN_DURATION_SECONDS);
      if (nextPlayer === 'sen') {
        hasDrawnRef.current = false;
        setHasDrawnThisTurn(false);
        showTableBanner('Sıra Sende', 2500);
      }
      activeTurnRef.current = nextPlayer;
      setActiveTurn(nextPlayer);
    },
    [declareWinner, showTableBanner]
  );

  // Authentic bot turn: wait 2s -> draw 1 tile from deck -> discard 1 tile visibly with sound -> pass turn
  const performBotTurn = useCallback(
    (bot: BotId, isTimeoutAuto = false) => {
      if (gameEnded) return;
      lastTurnActivityRef.current = Date.now();
      const hand = [...botHandsRef.current[bot]];
      const outBoxKey = getBotDiscardBoxKey(bot);
      const okeySpec = getOkeyFromIndicator(indicatorRef.current);

      // Opening-round Gösterge check for bots
      if (
        !indicatorDeclaredRef.current &&
        botTurnCountRef.current[bot] === 0 &&
        hand.some((t) => isSameFaceAsIndicator(t, indicatorRef.current))
      ) {
        declareIndicator(bot);
      }
      botTurnCountRef.current[bot] += 1;

      const nextDiscards = { ...discardsRef.current };

      // Draw 1 tile from center deck (unless bot already holds 15 tiles)
      if (hand.length < 15) {
        const currentDeck = deckRef.current;
        if (currentDeck.length === 0) {
          triggerDrawGame();
          return;
        }
        const drawn = currentDeck[currentDeck.length - 1];
        deckRef.current = currentDeck.slice(0, -1);
        setDeck(deckRef.current);
        hand.push(drawn);
        playTileClickSound();

        if ((drawn.isOkey || drawn.isFakeOkey) && activeTabRef.current === 'oyun') {
          lastOkeySpokenAtRef.current = Date.now();
          playChimeSound();
        }
      }

      // Guard if hand was somehow empty
      if (hand.length === 0) {
        advanceToNextPlayer(bot);
        return;
      }

      // Check if bot holds a real winning hand after drawing!
      const winDiscardIdx = findWinningDiscardIndex(hand, okeySpec);
      if (winDiscardIdx !== -1 && !isTimeoutAuto) {
        const [finishingTile] = hand.splice(winDiscardIdx, 1);
        botHandsRef.current[bot] = hand;
        nextDiscards[outBoxKey] = finishingTile;
        discardsRef.current = nextDiscards;
        setDiscards(nextDiscards);
        setPlayers((prev) => ({
          ...prev,
          [bot]: { ...prev[bot], tileCount: hand.length },
        }));
        playTileDiscardSound();
        declareWinner(bot, Boolean(finishingTile.isOkey));
        return;
      }

      // Normal discard: throw 1 real tile from hand to the table box so it appears visibly
      const discardIdx = pickBotDiscardIndex(hand);
      const [thrown] = hand.splice(discardIdx, 1);
      botHandsRef.current[bot] = hand;

      nextDiscards[outBoxKey] = thrown;
      discardsRef.current = nextDiscards;
      setDiscards(nextDiscards);
      setPlayers((prev) => ({
        ...prev,
        [bot]: { ...prev[bot], tileCount: hand.length },
      }));
      setMoveCount((prev) => prev + 1);
      playTileDiscardSound();
      advanceToNextPlayer(bot);
    },
    [gameEnded, declareIndicator, triggerDrawGame, declareWinner, advanceToNextPlayer]
  );

  // Drag a tile from rack onto bottom-right discard box (or auto-discard on timeout)
  const executeDiscardFromSlot = useCallback(
    (fromIndex: number, isTimeoutAuto: boolean) => {
      if (
        gameEnded ||
        eliminatedRef.current.sen ||
        activeTurnRef.current !== 'sen'
      ) {
        return;
      }
      const tile = rackRef.current[fromIndex];
      if (!tile) return;

      const currentCount = rackRef.current.filter(Boolean).length;

      // Enforce draw-before-discard rule on manual discards (player must hold 15 tiles to discard)
      if (!isTimeoutAuto && currentCount < 15) {
        showTableBanner('Önce taş çekmelisin!');
        return;
      }

      if (!isTimeoutAuto) {
        missedByPlayerRef.current = { ...missedByPlayerRef.current, sen: 0 };
        setMissedByPlayer((prev) => ({ ...prev, sen: 0 }));
      }

      const nextSlots = [...rackRef.current];
      nextSlots[fromIndex] = null;
      rackRef.current = nextSlots;
      setRackSlots(nextSlots);

      const nextDiscards = { ...discardsRef.current, bottomRight: tile };
      discardsRef.current = nextDiscards;
      setDiscards(nextDiscards);
      setSenHasDiscardedOnce(true);
      setMoveCount((prev) => prev + 1);
      playTileDiscardSound();

      // Check real win condition: remaining 14 tiles form valid sets/runs or 7 pairs
      const remainingTiles = nextSlots.filter((t): t is Tile => Boolean(t));
      const okeySpec = getOkeyFromIndicator(indicatorRef.current);
      if (
        !isTimeoutAuto &&
        remainingTiles.length === 14 &&
        isWinningHand(remainingTiles, okeySpec)
      ) {
        declareWinner('sen', Boolean(tile.isOkey));
        return;
      }

      // If deck is already empty and nobody finished after this discard, keep going only if discard can be taken
      clearTurnTimers();
      advanceToNextPlayer('sen');
    },
    [gameEnded, showTableBanner, clearTurnTimers, advanceToNextPlayer, declareWinner]
  );

  // Explicit "Bitir" attempt: strictly locked when it is NOT Sen's turn
  const handleAttemptFinish = useCallback(() => {
    if (
      gameEnded ||
      eliminatedRef.current.sen ||
      activeTurnRef.current !== 'sen'
    ) {
      return;
    }
    const okeySpec = getOkeyFromIndicator(indicatorRef.current);
    const tiles = rackRef.current.filter((t): t is Tile => Boolean(t));

    if (tiles.length === 15) {
      const slotEntries = rackRef.current
        .map((t, idx) => (t ? { t, idx } : null))
        .filter((e): e is { t: Tile; idx: number } => Boolean(e));

      let winIdx = -1;
      for (const entry of slotEntries) {
        const rest = slotEntries
          .filter((other) => other.idx !== entry.idx)
          .map((other) => other.t);
        if (isWinningHand(rest, okeySpec)) {
          if (!entry.t.isOkey) {
            winIdx = entry.idx;
            break;
          }
          winIdx = entry.idx;
        }
      }

      if (winIdx !== -1) {
        executeDiscardFromSlot(winIdx, false);
        return;
      }
    } else if (tiles.length === 14 && isWinningHand(tiles, okeySpec)) {
      declareWinner('sen', false);
      return;
    }

    // Invalid finish: do NOT end the game, keep tile in rack, alert visually
    playTileClickSound();
    showTableBanner('Bu el bitmez!', 3200);
  }, [gameEnded, executeDiscardFromSlot, declareWinner, showTableBanner]);

  const handleDiscardTile = useCallback(
    (fromIndex: number) => {
      executeDiscardFromSlot(fromIndex, false);
    },
    [executeDiscardFromSlot]
  );

  // Bot turns play after 2 seconds ONLY when owner clicked Botlarla Oyna
  useEffect(() => {
    if (!playWithBots || activeTab !== 'oyun' || gameEnded || activeTurn === 'sen') return;
    if (eliminatedPlayers[activeTurn]) {
      advanceToNextPlayer(activeTurn);
      return;
    }

    const aliveCount = TURN_ORDER.filter((p) => !eliminatedPlayers[p]).length;
    if (aliveCount <= 1) return;

    lastTurnActivityRef.current = Date.now();
    const botTimer = window.setTimeout(() => {
      performBotTurn(activeTurn as BotId, false);
    }, 2000);

    return () => window.clearTimeout(botTimer);
  }, [
    playWithBots,
    activeTab,
    gameEnded,
    activeTurn,
    eliminatedPlayers,
    performBotTurn,
    advanceToNextPlayer,
  ]);

  // Self-healing watchdog: if a turn stalls silently for >4.5s, continue automatically
  useEffect(() => {
    if (!playWithBots || activeTab !== 'oyun' || gameEnded) return;
    const watchdog = window.setInterval(() => {
      const currentTurn = activeTurnRef.current;
      if (currentTurn === 'sen') {
        if (eliminatedRef.current.sen) {
          advanceToNextPlayer('sen');
        }
        return;
      }
      if (eliminatedRef.current[currentTurn]) {
        advanceToNextPlayer(currentTurn);
        return;
      }
      if (Date.now() - lastTurnActivityRef.current > 4500) {
        performBotTurn(currentTurn as BotId, true);
      }
    }, 2000);
    return () => window.clearInterval(watchdog);
  }, [playWithBots, activeTab, gameEnded, performBotTurn, advanceToNextPlayer]);

  // Speak turn announcement with the player's name strictly when the turn genuinely switches to them
  useEffect(() => {
    const prev = prevTurnRef.current;
    prevTurnRef.current = activeTurn;
    if (
      playWithBots &&
      activeTab === 'oyun' &&
      !gameEnded &&
      !eliminatedPlayers[activeTurn] &&
      prev !== activeTurn
    ) {
      const playerName = playersRef.current[activeTurn].name;
      speakTurkish(formatTurnAnnouncement(playerName));
    }
  }, [playWithBots, activeTurn, activeTab, gameEnded, eliminatedPlayers]);

  // Turn timer: 1st timeout auto-draws (if needed) & auto-discards, 2nd eliminates ONLY that player
  useEffect(() => {
    if (!playWithBots || activeTab !== 'oyun' || gameEnded || eliminatedPlayers[activeTurn]) {
      return;
    }

    if (turnSecondsLeft <= 0) {
      const currentMissed = missedByPlayerRef.current[activeTurn] ?? 0;
      if (currentMissed >= 1) {
        // 2nd timeout -> eliminate ONLY this player, remaining 3 keep playing!
        const nextEliminated = {
          ...eliminatedRef.current,
          [activeTurn]: true,
        };
        eliminatedRef.current = nextEliminated;
        setEliminatedPlayers(nextEliminated);

        const nextMissed = {
          ...missedByPlayerRef.current,
          [activeTurn]: 2,
        };
        missedByPlayerRef.current = nextMissed;
        setMissedByPlayer(nextMissed);

        advanceToNextPlayer(activeTurn, nextEliminated);
      } else {
        // 1st timeout -> mark 1/2 and auto-draw (if needed) + auto-discard
        const nextMissed = {
          ...missedByPlayerRef.current,
          [activeTurn]: 1,
        };
        missedByPlayerRef.current = nextMissed;
        setMissedByPlayer(nextMissed);

        if (activeTurn === 'sen') {
          // If Sen hasn't drawn yet this turn (14 tiles), draw 1 automatically first
          const senCount = rackRef.current.filter(Boolean).length;
          if (senCount < 15 && deckRef.current.length > 0) {
            const top = deckRef.current[deckRef.current.length - 1];
            deckRef.current = deckRef.current.slice(0, -1);
            setDeck(deckRef.current);
            const emptyIdx = rackRef.current.findIndex((s) => s === null);
            if (emptyIdx !== -1) {
              const nextRack = [...rackRef.current];
              nextRack[emptyIdx] = top;
              rackRef.current = nextRack;
              setRackSlots(nextRack);
            }
          } else if (senCount < 15 && deckRef.current.length === 0) {
            triggerDrawGame();
            return;
          }

          const lastIdx = rackRef.current
            .map((t, i) => (t && !t.isOkey ? i : -1))
            .filter((i) => i !== -1)
            .pop();
          const fallbackIdx = rackRef.current
            .map((t, i) => (t ? i : -1))
            .filter((i) => i !== -1)
            .pop();
          const idxToDrop = lastIdx ?? fallbackIdx;
          if (idxToDrop !== undefined) {
            executeDiscardFromSlot(idxToDrop, true);
          } else {
            advanceToNextPlayer('sen');
          }
        } else {
          performBotTurn(activeTurn as BotId, true);
        }
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setTurnSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [
    playWithBots,
    activeTab,
    gameEnded,
    activeTurn,
    turnSecondsLeft,
    eliminatedPlayers,
    executeDiscardFromSlot,
    performBotTurn,
    triggerDrawGame,
    advanceToNextPlayer,
  ]);

  const handleDragStatusChange = useCallback(
    (isDragging: boolean, isOverDiscard: boolean) => {
      setIsDraggingTile(isDragging);
      setIsDragOverDiscard(isOverDiscard);
    },
    []
  );

  const resetHandState = useCallback(() => {
    clearTurnTimers();
    const fresh = createInitialGameData();
    const initialRack = fresh.rackSlots;
    const initialDeck = fresh.deck;

    botHandsRef.current = fresh.botHands;
    botTurnCountRef.current = { zeynep: 0, baran: 0, karsi: 0 };
    deckRef.current = initialDeck;
    rackRef.current = initialRack;
    discardsRef.current = fresh.discards;
    indicatorRef.current = fresh.indicatorTile;
    indicatorDeclaredRef.current = null;

    const nextPlayers = buildPlayersFromRoster(tableRosterRef.current, {
      sen: initialRack.filter(Boolean).length,
      zeynep: fresh.botHands.zeynep.length,
      baran: fresh.botHands.baran.length,
      karsi: fresh.botHands.karsi.length,
    });
    playersRef.current = nextPlayers;
    setPlayers(nextPlayers);
    setIndicatorTile(fresh.indicatorTile);
    setDeck(initialDeck);
    setRackSlots(initialRack);
    setDiscards(fresh.discards);
    setMoveCount(100);
    // Starting player (Sen) receives 15 tiles, so first turn must discard without drawing
    hasDrawnRef.current = true;
    setHasDrawnThisTurn(true);
    setSenHasDiscardedOnce(false);
    setIndicatorDeclaredBy(null);
    setTableBanner(null);
    missedByPlayerRef.current = INITIAL_MISSED;
    setMissedByPlayer(INITIAL_MISSED);
    eliminatedRef.current = INITIAL_ELIMINATED;
    setEliminatedPlayers(INITIAL_ELIMINATED);
    lastFiveSpokenRef.current = null;
    setTurnSecondsLeft(TURN_DURATION_SECONDS);
    setActiveTurn('sen');
    prevTurnRef.current = 'sen';
    setIsDraggingTile(false);
    setIsDragOverDiscard(false);
    setZeynepDragHoverSlot(null);
    setWinner(null);
    setFinishedWithOkey(false);
    setIsDrawGame(false);
    setDrawCountdown(30);
    setVoteEntries(createGameVoteEntries(nextPlayers));
    if (activeTabRef.current === 'oyun') {
      void speakFlowLine(PLAYER_FLOW_COPY.gameStarted, { mutedDelayMs: 800 });
      void speakFlowLine(formatTurnAnnouncement(nextPlayers.sen.name), {
        mutedDelayMs: 700,
      });
      prevTurnRef.current = 'sen';
    }
  }, [clearTurnTimers]);


  const handleNewTableFromWin = useCallback(() => {
    const winPlayerId: PlayerId = winner?.id ?? 'sen';
    const seatByPlayerId: Record<PlayerId, WaitingSeatId> = {
      karsi: 'elif',
      baran: 'baran',
      zeynep: 'zeynep',
      sen: 'sen',
    };
    const winSeatId = seatByPlayerId[winPlayerId];
    const winName = winner?.name ?? playersRef.current[winPlayerId].name;
    const winAvatar = winner?.avatarUrl ?? playersRef.current[winPlayerId].avatarUrl;

    const currentRoster = tableRosterRef.current;
    const kickedNames = currentRoster
      .filter((slot) => slot.id !== winSeatId)
      .map((slot) => slot.name);

    let nextRoster: WaitingRosterSlot[];
    if (playWithBotsRef.current) {
      nextRoster = DEFAULT_TABLE_ROSTER.map((slot) =>
        slot.id === winSeatId
          ? { id: slot.id, name: winName, avatarUrl: winAvatar }
          : slot
      );
    } else {
      nextRoster = EMPTY_TABLE_ROSTER.map((slot) =>
        slot.id === winSeatId
          ? { id: slot.id, name: winName, avatarUrl: winAvatar }
          : slot
      );
    }

    tableRosterRef.current = nextRoster;
    setTableRoster(nextRoster);
    resetHandState();
    setKeptWinnerName(winName);
    setKeptWinnerAvatarUrl(winAvatar);
    setKeptWinnerSeatId(winSeatId);
    setKickedLoserNames(kickedNames);
    setIsLinkCodeInComments(false);
    setIsAdminWinnerPreview(false);
    // Keep the winner seated at the table (never send winner to Yayın)
    setActiveTab('bekleme');
  }, [resetHandState, winner]);

  // Keep winner screen visible for 5 seconds before keeping champion at table for the next 3 challengers
  // (Skip auto-redirect if owner manually opened Kazanan preview via Admin menu)
  useEffect(() => {
    if (!winner || isAdminWinnerPreview) return;
    const timer = window.setTimeout(() => {
      handleNewTableFromWin();
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [winner, isAdminWinnerPreview, handleNewTableFromWin]);

  const handleReturnToWaitingRoom = useCallback(() => {
    const targetRoster = playWithBotsRef.current
      ? DEFAULT_TABLE_ROSTER
      : EMPTY_TABLE_ROSTER;
    tableRosterRef.current = targetRoster;
    setTableRoster(targetRoster);
    resetHandState();
    setKeptWinnerName(null);
    setKeptWinnerAvatarUrl(null);
    setKeptWinnerSeatId(null);
    setKickedLoserNames([]);
    setIsLinkCodeInComments(false);
    setIsAdminWinnerPreview(false);
    setActiveTab('bekleme');
  }, [resetHandState]);

  const handleAdminNavigate = useCallback((tab: TabId) => {
    unlockAudioAndSpeech();
    clearSpeechQueue(true);
    setIntroVideoOpen(false);
    setWinner(null);
    setIsAdminWinnerPreview(false);
    setIsDrawGame(false);
    setActiveTab(tab);
  }, []);

  const handleAdminUnlock = useCallback(() => {
    unlockAudioAndSpeech();
    clearSpeechQueue(true);
    setIsAdminUnlocked(true);
    setIntroVideoOpen(false);
    setWinner(null);
    setIsAdminWinnerPreview(false);
    setIsDrawGame(false);
    setActiveTab('bekleme');
  }, []);

  const handleSeatedPlayersSync = useCallback(
    (seated: SeatedBroadcastPlayer[]) => {
      const verifiedSeated = seated.filter((p) => p.verified && p.joinedWaiting);
      if (playWithBotsRef.current && verifiedSeated.length === 0) return;
      const seatOrder: WaitingSeatId[] = ['elif', 'baran', 'zeynep', 'sen'];
      const nextRoster: WaitingRosterSlot[] = seatOrder.map((seatId) => {
        const match = verifiedSeated.find((p) => p.seatId === seatId);
        if (match) {
          return {
            id: seatId,
            name: match.name,
            avatarUrl: match.avatarUrl || '',
          };
        }
        return {
          id: seatId,
          name: seatId === 'sen' ? INITIAL_PLAYERS.sen.name : 'Boş Masa',
          avatarUrl: seatId === 'sen' ? INITIAL_PLAYERS.sen.avatarUrl : '',
        };
      });

      const current = tableRosterRef.current;
      const isSame =
        current.length === nextRoster.length &&
        current.every(
          (slot, idx) =>
            slot.id === nextRoster[idx].id &&
            slot.name === nextRoster[idx].name &&
            (slot.avatarUrl || '') === (nextRoster[idx].avatarUrl || '')
        );
      if (isSame) return;

      tableRosterRef.current = nextRoster;
      setTableRoster(nextRoster);
      const nextPlayers = buildPlayersFromRoster(nextRoster, {
        sen: rackRef.current.filter(Boolean).length,
        zeynep: verifiedSeated.some((p) => p.seatId === 'zeynep') ? 14 : 0,
        baran: verifiedSeated.some((p) => p.seatId === 'baran') ? 14 : 0,
        karsi: verifiedSeated.some((p) => p.seatId === 'elif') ? 14 : 0,
      });
      playersRef.current = nextPlayers;
      setPlayers(nextPlayers);
    },
    []
  );

  const handleAdminOpenWinner = useCallback(() => {
    setIntroVideoOpen(false);
    setIsDrawGame(false);
    setFinishedWithOkey(false);
    setIsAdminWinnerPreview(true);
    setWinner(playersRef.current.sen);
    playChimeSound();
  }, []);

  const handleTogglePlayWithBots = useCallback(() => {
    unlockAudioAndSpeech();
    clearSpeechQueue(true);
    playWithBotsRef.current = true;
    setPlayWithBots(true);

    tableRosterRef.current = DEFAULT_TABLE_ROSTER;
    setTableRoster(DEFAULT_TABLE_ROSTER);
    setIsAdminWinnerPreview(false);
    setIsDrawGame(false);
    setWinner(null);
    resetHandState();
    lastTurnActivityRef.current = Date.now();
    setActiveTab('oyun');
    showTableBanner('Sıra Sende', 2600);
  }, [resetHandState, showTableBanner]);

  const handleUpdateAdminSettings = useCallback(
    (partial: Partial<AdminSettings>) => {
      setAdminSettings((prev) => {
        const next = { ...prev, ...partial };
        setVoiceEnabled(next.voiceEnabled);
        fetch('/api/admin/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(partial),
        }).catch(() => {});
        return next;
      });
    },
    []
  );

  const handleEnterWaitingWithTestBots = useCallback(() => {
    unlockAudioAndSpeech();
    playWithBotsRef.current = true;
    setPlayWithBots(true);
    tableRosterRef.current = DEFAULT_TABLE_ROSTER;
    setTableRoster(DEFAULT_TABLE_ROSTER);
    setIsAdminWinnerPreview(false);
    setIsDrawGame(false);
    setWinner(null);
    resetHandState();
    setActiveTab('bekleme');
  }, [resetHandState]);

  const handleAdminStartGameFromWaiting = useCallback(() => {
    unlockAudioAndSpeech();
    setKeptWinnerSeatId(null);
    resetHandState();
    lastTurnActivityRef.current = Date.now();
    setActiveTab('oyun');
    showTableBanner('Sıra Sende', 2600);
  }, [resetHandState, showTableBanner]);

  const handleStartIntroVideo = useCallback(() => {
    unlockAudioAndSpeech();
    clearSpeechQueue(true);
    setIntroVideoOpen(true);
  }, []);

  const handleCloseIntroVideo = useCallback(() => {
    clearSpeechQueue(true);
    setIntroVideoOpen(false);
  }, []);

  // On draw game (deck exhausted), wait 10 seconds, then reset and return to Bekleme Odası
  useEffect(() => {
    if (!isDrawGame) return;
    if (drawCountdown <= 0) {
      handleReturnToWaitingRoom();
      return;
    }
    const timer = window.setTimeout(() => {
      setDrawCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [isDrawGame, drawCountdown, handleReturnToWaitingRoom]);

  // Sen's displayed tile count strictly matches the tiles on the rack
  const myTileCount = rackSlots.reduce((acc, s) => (s ? acc + 1 : acc), 0);
  const okeySpec = getOkeyFromIndicator(indicatorTile);
  const canTakeThisTurn =
    activeTurn === 'sen' &&
    !eliminatedPlayers.sen &&
    !gameEnded &&
    !hasDrawnThisTurn &&
    myTileCount === 14;
  const canDeclareIndicator =
    !gameEnded &&
    !indicatorDeclaredBy &&
    !senHasDiscardedOnce &&
    activeTurn === 'sen' &&
    rackSlots.some((t) => isSameFaceAsIndicator(t, indicatorTile));

  return (
    <div className="relative min-h-dvh w-full flex justify-center overflow-x-hidden bg-[#120420]">
      {/* Real 9:16 purple palace background with chandeliers, sparkles & hearts */}
      <ChandelierBackdrop />

      <main className="relative z-10 w-full max-w-[440px] min-h-dvh flex flex-col">
        {/* DISCREET ADMIN 1996 NAVIGATION BAR (only visible if admin unlocked with password 1996) */}
        {isAdminUnlocked && (
          <nav
            aria-label="Yönetici Menüsü"
            className="relative z-[60] w-full px-2 py-1.5 flex items-center justify-between gap-1 bg-black/90 backdrop-blur-md border-b border-amber-400/60 shadow-md animate-soft-pop"
          >
            <div className="flex items-center gap-1 text-amber-300 shrink-0">
              <Shield className="w-3.5 h-3.5 text-amber-300" />
              <span className="font-display text-[10.5px] font-extrabold tracking-wide">
                1996
              </span>
            </div>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              <button
                type="button"
                onClick={() => handleAdminNavigate('link')}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  !winner && activeTab === 'link'
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Link
              </button>
              <button
                type="button"
                onClick={() => handleAdminNavigate('bekleme')}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  !winner && activeTab === 'bekleme'
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Bekleme
              </button>
              <button
                type="button"
                onClick={() => handleAdminNavigate('oyun')}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  !winner && activeTab === 'oyun'
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Oyun
              </button>
              <button
                type="button"
                onClick={handleAdminOpenWinner}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  winner !== null
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Kazanan
              </button>
              <button
                type="button"
                onClick={() => handleAdminNavigate('yayin')}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  !winner && activeTab === 'yayin'
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Yayın
              </button>
              <button
                type="button"
                onClick={handleStartIntroVideo}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  introVideoOpen
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Tanıtım
              </button>
              <button
                type="button"
                onClick={() => handleAdminNavigate('ayarlar')}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-bold transition-all cursor-pointer ${
                  !winner && !introVideoOpen && activeTab === 'ayarlar'
                    ? 'bg-amber-400 text-black font-extrabold shadow-sm'
                    : 'text-amber-100/80 hover:bg-white/10'
                }`}
              >
                Ayarlar
              </button>
              <button
                type="button"
                onClick={handleTogglePlayWithBots}
                className={`px-1.5 py-0.5 rounded-md font-display text-[10px] font-extrabold flex items-center gap-1 transition-all cursor-pointer border ${
                  playWithBots
                    ? 'bg-emerald-400 text-[#042415] border-emerald-200 shadow-sm'
                    : 'bg-amber-400/20 text-amber-200 border-amber-300/60 hover:bg-amber-400/35'
                }`}
              >
                <Bot className="w-3 h-3 shrink-0" />
                <span>Botlarla Oyna</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  clearSpeechQueue(true);
                  setIsAdminUnlocked(false);
                  setIntroVideoOpen(false);
                  setWinner(null);
                  setIsAdminWinnerPreview(false);
                  setIsDrawGame(false);
                  setActiveTab('link');
                  if (playWithBotsRef.current) {
                    playWithBotsRef.current = false;
                    setPlayWithBots(false);
                    tableRosterRef.current = EMPTY_TABLE_ROSTER;
                    setTableRoster(EMPTY_TABLE_ROSTER);
                    resetHandState();
                  }
                }}
                title="Yönetici Modunu Kapat"
                className="ml-0.5 text-white/50 hover:text-white p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </nav>
        )}

        {/* COMPACT TIKTOK LISTENER STATUS VISIBLE ON EVERY PAGE */}
        <div className="relative z-20 flex justify-end px-2.5 pt-1.5 shrink-0 pointer-events-none">
          <div
            aria-label="TikTok Bağlantı Durumu"
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold backdrop-blur-md border shadow-sm ${
              tikTokStatus.connected
                ? 'bg-emerald-950/75 border-emerald-400/70 text-emerald-200'
                : 'bg-black/60 border-white/20 text-white/75'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                tikTokStatus.connected
                  ? 'bg-emerald-400 animate-pulse'
                  : tikTokStatus.connecting
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-rose-400/80'
              }`}
            />
            <span className="truncate max-w-[180px]">
              {tikTokStatus.connected && tikTokStatus.username
                ? `Bağlı @${tikTokStatus.username}`
                : 'Bağlı değil'}
            </span>
          </div>
        </div>

        {/* BIG 2-LINE 3D EMBOSSED GOLD LOGO WITH CROWN */}
        <header className="relative z-20 flex flex-col items-center pt-1 pb-0.5 px-3 text-center shrink-0">
          <Crown
            className="w-6 h-6 text-amber-300 fill-amber-400 drop-shadow-[0_2px_10px_rgba(250,204,21,0.95)] -mb-1"
            strokeWidth={2.2}
          />
          <h1 className="flex flex-col items-center leading-[0.95]">
            <span className="gold-title-glow font-display text-[28px] sm:text-[32px] font-extrabold tracking-wide">
              TikTok
            </span>
            <span className="gold-title-glow font-display text-[24px] sm:text-[28px] font-extrabold tracking-wide">
              Okey Masası
            </span>
          </h1>
        </header>

        {/* LIVE TOP-VOTED PLAYERS & SCROLLING TRANSPARENT COMMENTS IN GAME */}
        {activeTab === 'oyun' && (
          <TransparentComments comments={comments} voteEntries={voteEntries} />
        )}

        {/* 1. LİNK SAYFASI */}
        {activeTab === 'link' && (
          <LinkScreen
            activeCode={issuedLinkCode}
            isCodeSeenInComments={isLinkCodeInComments}
            codeDurationSeconds={adminSettings.codeDurationSeconds}
            onCodeIssued={(code) => {
              setIssuedLinkCode(code);
              setIsLinkCodeInComments(false);
            }}
            onAdminUnlock={handleAdminUnlock}
            onEnterWaiting={(verified) => {
              setIsLinkCodeInComments(false);
              if (verified?.name) {
                const updatedRoster = tableRosterRef.current.map((slot) =>
                  slot.id === 'sen'
                    ? {
                        ...slot,
                        name: verified.name,
                        avatarUrl: verified.avatarUrl || slot.avatarUrl,
                      }
                    : slot
                );
                tableRosterRef.current = updatedRoster;
                setTableRoster(updatedRoster);
              }
              setActiveTab('bekleme');
            }}
          />
        )}

        {/* 2. BEKLEME ODASI */}
        {activeTab === 'bekleme' && (
          <WaitingRoomTable
            tableRoster={tableRoster}
            championSeatId={keptWinnerSeatId}
            playWithBots={playWithBots}
            isAdminUnlocked={isAdminUnlocked}
            requiredPlayers={adminSettings.selectedPlayerCount}
            onAdminEnableBots={handleEnterWaitingWithTestBots}
            onAdminStartGame={handleAdminStartGameFromWaiting}
            onCountdownFinish={() => {
              setKeptWinnerSeatId(null);
              resetHandState();
              setActiveTab('oyun');
            }}
          />
        )}

        {/* OWNER BROADCAST SCREEN (ONLY VISIBLE WHEN 1996 ADMIN IS UNLOCKED) */}
        {isAdminUnlocked && activeTab === 'yayin' && (
          <BroadcastScreen
            activeCode={issuedLinkCode}
            settings={adminSettings}
            winner={winner}
            onCodeIssued={(code) => {
              setIssuedLinkCode(code);
              setIsLinkCodeInComments(false);
            }}
            onSeatedPlayersSync={handleSeatedPlayersSync}
            onStartBroadcastMatch={resetHandState}
            players={players}
            activeTurn={activeTurn}
            indicatorTile={indicatorTile}
            deckCount={deck.length}
            myTileCount={myTileCount}
            turnSecondsLeft={turnSecondsLeft}
            eliminatedPlayers={eliminatedPlayers}
            canDraw={canTakeThisTurn && deck.length > 0}
            onDrawTile={handleDrawTile}
            discards={discards}
            canTakeFromZeynep={canTakeThisTurn}
            onTakeFromZeynep={handleTakeFromZeynep}
            discardBoxRef={discardBoxRef}
            rackSlotRefs={rackSlotRefs}
            onZeynepDragHover={setZeynepDragHoverSlot}
            isDraggingTile={isDraggingTile}
            isDragOverDiscard={isDragOverDiscard}
          />
        )}

        {/* OWNER SETTINGS & TEST PAGE (ONLY VISIBLE WHEN 1996 ADMIN IS UNLOCKED) */}
        {isAdminUnlocked && activeTab === 'ayarlar' && (
          <OwnerSettingsScreen
            settings={adminSettings}
            onUpdateSettings={handleUpdateAdminSettings}
            activeCode={issuedLinkCode}
            onCodeIssued={(code) => {
              setIssuedLinkCode(code);
              setIsLinkCodeInComments(false);
            }}
            onEnterWaitingWithTestBots={handleEnterWaitingWithTestBots}
            onStartPlayerWatch={handleStartIntroVideo}
          />
        )}

        {/* TAB 4: OYUN */}
        {activeTab === 'oyun' && (
          <div className="flex-1 flex flex-col justify-between pb-1">
            <GameTable
              players={players}
              activeTurn={activeTurn}
              indicatorTile={indicatorTile}
              deckCount={deck.length}
              myTileCount={myTileCount}
              turnSecondsLeft={turnSecondsLeft}
              eliminatedPlayers={eliminatedPlayers}
              canDraw={canTakeThisTurn && deck.length > 0}
              onDrawTile={handleDrawTile}
              discards={discards}
              canTakeFromZeynep={canTakeThisTurn}
              onTakeFromZeynep={handleTakeFromZeynep}
              discardBoxRef={discardBoxRef}
              rackSlotRefs={rackSlotRefs}
              onZeynepDragHover={setZeynepDragHoverSlot}
              isDraggingTile={isDraggingTile}
              isDragOverDiscard={isDragOverDiscard}
              canDeclareIndicator={canDeclareIndicator}
              onDeclareIndicator={() => declareIndicator('sen')}
            />

            {(tableBanner ||
              (!gameEnded && !eliminatedPlayers.sen && activeTurn === 'sen')) && (
              <div className="fixed top-[132px] left-1/2 -translate-x-1/2 z-40 pointer-events-none flex items-center justify-center gap-1.5 rounded-full bg-black/88 border border-amber-300/90 px-3.5 py-1.5 shadow-[0_0_20px_rgba(250,204,21,0.55)] animate-soft-pop whitespace-nowrap">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="text-[12px] font-extrabold text-yellow-200 tracking-wide">
                  {tableBanner ?? 'Sıra Sende'}
                </span>
              </div>
            )}

            {eliminatedPlayers.sen && (
              <div className="mx-2 mb-1 flex items-center justify-between gap-2 rounded-xl bg-rose-950/88 border border-rose-400/80 px-3 py-1.5 shadow-lg animate-soft-pop">
                <span className="text-[11px] font-bold text-rose-100">
                  Oyundan elendin · Kalan 3 oyuncu devam ediyor
                </span>
                <button
                  type="button"
                  onClick={handleReturnToWaitingRoom}
                  className="shrink-0 rounded-lg bg-amber-400 text-[#221102] px-2.5 py-1 text-[10.5px] font-extrabold cursor-pointer hover:brightness-110 active:scale-95"
                >
                  Bekleme Odası
                </button>
              </div>
            )}

            <WoodenRack
              slots={rackSlots}
              okeySpec={okeySpec}
              onMoveOrSwap={handleMoveOrSwap}
              onAttemptFinish={handleAttemptFinish}
              onSubmitComment={handleSubmitComment}
              discardBoxRef={discardBoxRef}
              rackSlotRefs={rackSlotRefs}
              externalHoverSlot={zeynepDragHoverSlot}
              canDiscard={
                activeTurn === 'sen' &&
                !gameEnded &&
                !eliminatedPlayers.sen &&
                myTileCount === 15
              }
              canFinish={
                activeTurn === 'sen' && !gameEnded && !eliminatedPlayers.sen
              }
              onDiscardTile={handleDiscardTile}
              onDragStatusChange={handleDragStatusChange}
            />
          </div>
        )}
      {/* Win Modal showing Tebrikler, winner's portrait photo, name & Okey finish badge */}
      {winner && activeTab !== 'yayin' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[330px] rounded-2xl bg-gradient-to-b from-[#2f1152] to-[#140724] border-2 border-amber-300 p-6 text-center shadow-[0_0_40px_rgba(250,204,21,0.4)] animate-soft-pop">
            <Trophy className="w-10 h-10 text-amber-300 mx-auto drop-shadow-[0_0_16px_rgba(250,204,21,0.95)]" />
            <h2 className="gold-title-glow mt-1 font-display text-[36px] font-extrabold leading-none">
              Tebrikler
            </h2>
            <div className="mt-4 mx-auto w-[92px] h-[92px] rounded-full p-[3px] bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-600 shadow-[0_0_28px_rgba(251,191,36,0.85)]">
              <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border-2 border-white/75 flex items-center justify-center">
                <span className="font-display text-[32px] font-extrabold text-amber-200 select-none">
                  {winner.name.charAt(0).toUpperCase()}
                </span>
                {winner.avatarUrl && (
                  <img
                    src={winner.avatarUrl}
                    alt={winner.name}
                    loading="eager"
                    className="absolute inset-0 w-full h-full object-cover object-center block"
                  />
                )}
              </div>
            </div>
            <p className="mt-3 font-display text-[24px] font-extrabold text-white tracking-wide drop-shadow">
              {winner.name}
            </p>
            {finishedWithOkey && (
              <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#7f0e1c] via-[#b91c1c] to-[#7f0e1c] border border-yellow-200 px-3 py-1 shadow-[0_0_16px_rgba(250,204,21,0.65)]">
                <Sparkles className="w-3.5 h-3.5 text-yellow-200" />
                <span className="text-[12px] font-extrabold text-yellow-200 tracking-wide">
                  Okey atarak bitirdi
                </span>
              </div>
            )}
            <p className="mt-2 text-[12.5px] font-semibold text-amber-100/90">
              {isAdminWinnerPreview
                ? 'Yönetici önizlemesi · Yukarıdan sayfalara geçebilirsin'
                : 'Yeni oyun için bekleme odasına dönülüyor...'}
            </p>
            <button
              type="button"
              onClick={handleNewTableFromWin}
              className="mt-5 w-full min-h-[48px] rounded-xl bg-gradient-to-b from-yellow-300 to-amber-500 text-[#1d0f02] border border-yellow-100 font-display font-extrabold text-[15px] flex items-center justify-center gap-2 cursor-pointer shadow-[0_6px_18px_rgba(250,204,21,0.42)] hover:brightness-110 active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Bekleme Odasına Dön</span>
            </button>
          </div>
        </div>
      )}

      {/* Draw Modal shown when deck runs out */}
      {isDrawGame && !winner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/86 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[340px] rounded-2xl bg-gradient-to-b from-[#2f1152] to-[#140724] border-2 border-amber-300 p-6 text-center shadow-[0_0_44px_rgba(250,204,21,0.4)] animate-soft-pop">
            <h2 className="gold-title-glow font-display text-[30px] sm:text-[34px] font-extrabold leading-tight">
              Oyunun kazananı olmadı
            </h2>
            <div className="mt-4 mx-auto w-[84px] h-[84px] rounded-full border-[3px] border-amber-300 bg-black/65 flex flex-col items-center justify-center shadow-[0_0_24px_rgba(250,204,21,0.55)]">
              <span className="gold-title-glow font-display text-[34px] font-extrabold leading-none tabular-nums">
                {drawCountdown}
              </span>
              <span className="text-[10px] font-extrabold text-amber-200 uppercase tracking-wider mt-0.5">
                saniye
              </span>
            </div>
            <p className="mt-4 text-[13px] font-semibold text-amber-100/95">
              Süre bitince yeni oyun için bekleme odasına dönülecek
            </p>
            <button
              type="button"
              onClick={handleReturnToWaitingRoom}
              className="mt-5 w-full min-h-[46px] rounded-xl bg-gradient-to-b from-yellow-300 to-amber-500 text-[#1d0f02] border border-yellow-100 font-display font-extrabold text-[15px] flex items-center justify-center gap-2 cursor-pointer shadow-[0_6px_18px_rgba(250,204,21,0.4)] hover:brightness-110 active:scale-[0.98]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Bekleme Odasına Dön</span>
            </button>
          </div>
        </div>
      )}
      {/* OWNER-ONLY COMPACT DIAGNOSTIC LOG (NEVER SHOWN TO NORMAL PLAYERS) */}
      {isAdminUnlocked && (
        <aside
          aria-label="Hata Günlüğü"
          className="relative z-20 mx-2 mb-2 mt-1 rounded-xl bg-black/82 border border-amber-400/40 px-2.5 py-1.5 text-[10px] shadow-md shrink-0"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-0.5 mb-1">
            <span className="font-display font-extrabold text-amber-300 tracking-wide">
              Hata Günlüğü
            </span>
            <span className="text-white/45 tabular-nums">
              {diagnosticLogs.length} kayıt
            </span>
          </div>
          <div className="max-h-[76px] overflow-y-auto space-y-0.5 pr-0.5">
            {diagnosticLogs.length === 0 ? (
              <p className="text-white/45 italic">Henüz kayıt yok</p>
            ) : (
              diagnosticLogs
                .slice()
                .reverse()
                .map((log) => (
                  <div
                    key={log.id}
                    className={`flex items-start gap-1.5 leading-snug ${
                      log.type === 'matched'
                        ? 'text-emerald-300 font-bold'
                        : log.type === 'unmatched'
                        ? 'text-rose-300 font-semibold'
                        : log.type === 'code_saved'
                        ? 'text-amber-200 font-semibold'
                        : 'text-white/85'
                    }`}
                  >
                    <span className="text-white/40 tabular-nums shrink-0">
                      {log.time}
                    </span>
                    <span className="break-words">{log.message}</span>
                  </div>
                ))
            )}
          </div>
        </aside>
      )}
      {/* STANDALONE TANITIM VİDEOSU (GÖZ) — COMPLETELY SEPARATE FROM NORMAL ENTRY */}
      {isAdminUnlocked && introVideoOpen && (
        <IntroVideoModal onClose={handleCloseIntroVideo} />
      )}
      </main>
    </div>
  );
}
