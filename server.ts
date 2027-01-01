import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import dotenv from 'dotenv';
import {
  ControlEvent,
  TikTokLiveConnection,
  WebcastEvent,
} from 'tiktok-live-connector';

dotenv.config();

interface AdminSettings {
  codeDurationSeconds: number;
  countdownSeconds: number;
  selectedPlayerCount: number;
  voiceEnabled: boolean;
  likeRankingEnabled: boolean;
}

interface IssuedCodeEntry {
  code: string;
  sessionId: string;
  userKey: string | null;
  createdAt: number;
  expiresAt: number;
  matchedAt: number | null;
  enteredWaiting: boolean;
  used: boolean;
  status: 'pending' | 'checking' | 'verified';
  author: string | null;
  avatarUrl: string | null;
  checkingStartedAt: number | null;
  resolvedStatus: 'verified' | null;
}

interface StoredComment {
  id: string;
  author: string;
  text: string;
  avatarUrl: string | null;
  createdAt: number;
}

interface StreamBubbleEvent {
  id: string;
  type: 'comment' | 'like' | 'gift';
  author: string;
  text: string;
  avatarUrl: string | null;
  count?: number;
  createdAt: number;
}

type SeatId = 'elif' | 'baran' | 'zeynep' | 'sen';

interface LikeLeaderboardEntry {
  key: string;
  name: string;
  avatarUrl: string;
  likes: number;
  votes: number;
  disqualified: boolean;
  verified: boolean;
  joinedWaiting: boolean;
  lastUpdatedAt: number;
}

interface SeatedBroadcastPlayer {
  seatId: SeatId;
  key: string;
  name: string;
  avatarUrl: string;
  likes: number;
  votes: number;
  verified: boolean;
  joinedWaiting: boolean;
  joinedAt: number;
}

interface ReplacementAnnouncement {
  id: number;
  names: string[];
}

const CHECK_DURATION_MS = 1_600;
const SEAT_ORDER: SeatId[] = ['elif', 'baran', 'zeynep', 'sen'];

const adminSettings: AdminSettings = {
  codeDurationSeconds: 60,
  countdownSeconds: 60,
  selectedPlayerCount: 4,
  voiceEnabled: true,
  likeRankingEnabled: true,
};

const issuedCodes = new Map<string, IssuedCodeEntry>();
const liveComments: StoredComment[] = [];
const streamEvents: StreamBubbleEvent[] = [];
interface InvitedCandidate {
  key: string;
  name: string;
}

const likeLeaderboard = new Map<string, LikeLeaderboardEntry>();
const voteHistory = new Set<string>();
let seatedPlayers: SeatedBroadcastPlayer[] = [];
let invitedCandidates: InvitedCandidate[] = [];
let initialAnnouncementDone = false;
let waitingForReplacement = false;
let roundEndsAt: number | null = null;
let roundTimerActive = false;
let announcementCounter = 0;
let announcementEvent: ReplacementAnnouncement | null = null;
let replacementEvent: ReplacementAnnouncement | null = null;

let activeTikTokConnection: TikTokLiveConnection | null = null;
let tikTokConnected = false;
let tikTokConnecting = false;
let tikTokUsername = '';
let tikTokError: string | null = null;
let shouldStayConnected = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
const MATCH_RETENTION_MS = 60 * 60_000; // Keep matched codes for 60 minutes so late returns are accepted

interface DiagnosticLogEntry {
  id: string;
  time: string;
  type: 'code_saved' | 'comment' | 'matched' | 'unmatched';
  message: string;
}

const diagnosticLogs: DiagnosticLogEntry[] = [];

function formatTimeTR(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

function pushDiagnosticLog(
  type: DiagnosticLogEntry['type'],
  message: string
) {
  const now = Date.now();
  diagnosticLogs.push({
    id: `log-${now}-${Math.floor(Math.random() * 10000)}`,
    time: formatTimeTR(now),
    type,
    message,
  });
  if (diagnosticLogs.length > 30) {
    diagnosticLogs.shift();
  }
}

function extractUserAvatar(user?: {
  profilePicture?: { url?: string[]; urlList?: string[] };
  avatarThumb?: { url?: string[]; urlList?: string[] };
  avatarMedium?: { url?: string[]; urlList?: string[] };
  avatarLarge?: { url?: string[]; urlList?: string[] };
}): string | null {
  return (
    user?.profilePicture?.url?.[0] ||
    user?.profilePicture?.urlList?.[0] ||
    user?.avatarThumb?.urlList?.[0] ||
    user?.avatarThumb?.url?.[0] ||
    user?.avatarMedium?.urlList?.[0] ||
    user?.avatarMedium?.url?.[0] ||
    user?.avatarLarge?.urlList?.[0] ||
    user?.avatarLarge?.url?.[0] ||
    null
  );
}

function extractFourDigitCodes(text: string): string[] {
  const results = new Set<string>();
  const directMatches = text.match(/(?<!\d)\d{4}(?!\d)/g) || [];
  for (const m of directMatches) {
    results.add(m);
  }
  const compact = text.replace(/\s+/g, '');
  if (/^\d{4}$/.test(compact)) {
    results.add(compact);
  }
  return Array.from(results);
}

function pushStreamEvent(event: StreamBubbleEvent) {
  streamEvents.push(event);
  if (streamEvents.length > 40) {
    streamEvents.shift();
  }
}

function normalizeUserKey(rawKey: string): string {
  return rawKey.trim().toLowerCase();
}

function getSortedLeaderboard(): LikeLeaderboardEntry[] {
  return Array.from(likeLeaderboard.values()).sort((a, b) => {
    if (b.likes !== a.likes) return b.likes - a.likes;
    return a.lastUpdatedAt - b.lastUpdatedAt;
  });
}

function fillSeatsFromLeaderboard(): string[] {
  // Likers, commenters, and gifters NEVER sit automatically at the table.
  // Only players who enter a valid code and tap their profile picture sit down.
  return [];
}

function getVerifiedSeatedPlayers(): SeatedBroadcastPlayer[] {
  return seatedPlayers.filter((p) => p.verified && p.joinedWaiting);
}

function getEligibleReplacementLikers(
  excludeKeys: Set<string>,
  count: number
): InvitedCandidate[] {
  if (count <= 0) return [];
  const results: InvitedCandidate[] = [];
  for (const entry of getSortedLeaderboard()) {
    if (results.length >= count) break;
    if (entry.disqualified || entry.verified || entry.joinedWaiting) continue;
    if (excludeKeys.has(entry.key)) continue;
    results.push({ key: entry.key, name: entry.name });
  }
  return results;
}

function syncInvitedCandidates() {
  if (!adminSettings.likeRankingEnabled) return;
  const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));
  const verifiedSeated = getVerifiedSeatedPlayers();
  const seatedKeys = new Set(verifiedSeated.map((p) => p.key));

  // Drop candidates who already sat down or got disqualified
  invitedCandidates = invitedCandidates.filter((c) => {
    if (seatedKeys.has(c.key)) return false;
    const lb = likeLeaderboard.get(c.key);
    if (lb && lb.disqualified) return false;
    return true;
  });

  const needed = Math.max(0, maxSeats - verifiedSeated.length);
  if (needed === 0) {
    invitedCandidates = [];
    roundTimerActive = false;
    roundEndsAt = null;
    waitingForReplacement = false;
    return;
  }

  // Case 1: waiting for initial top-4 likers to be announced
  if (!initialAnnouncementDone) {
    const exclude = new Set<string>(seatedKeys);
    const topLikers = getEligibleReplacementLikers(exclude, needed);
    invitedCandidates = topLikers;
    if (topLikers.length >= needed) {
      initialAnnouncementDone = true;
      waitingForReplacement = false;
      roundTimerActive = false;
      roundEndsAt = null;
      announcementCounter += 1;
      announcementEvent = {
        id: announcementCounter,
        names: topLikers.map((c) => c.name),
      };
    }
    return;
  }

  // Case 2: waiting for next top liker(s) after a previous timeout disqualified someone
  if (waitingForReplacement && invitedCandidates.length < needed) {
    const exclude = new Set<string>([
      ...seatedKeys,
      ...invitedCandidates.map((c) => c.key),
    ]);
    const missing = needed - invitedCandidates.length;
    const replacements = getEligibleReplacementLikers(exclude, missing);
    if (replacements.length > 0) {
      invitedCandidates.push(...replacements);
      if (invitedCandidates.length >= needed || replacements.length > 0) {
        waitingForReplacement = false;
        roundTimerActive = false;
        roundEndsAt = null;
        announcementCounter += 1;
        const ev: ReplacementAnnouncement = {
          id: announcementCounter,
          names: replacements.map((c) => c.name),
        };
        announcementEvent = ev;
        replacementEvent = ev;
      }
    }
  }
}

function evaluateRoundExpiry() {
  const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));
  seatedPlayers = seatedPlayers.filter((p) => p.verified && p.joinedWaiting);
  const seatedKeys = new Set(seatedPlayers.map((p) => p.key));

  // Remove candidates who are already seated
  invitedCandidates = invitedCandidates.filter((c) => !seatedKeys.has(c.key));

  const needed = Math.max(0, maxSeats - seatedPlayers.length);
  if (needed === 0) {
    invitedCandidates = [];
    roundTimerActive = false;
    roundEndsAt = null;
    waitingForReplacement = false;
    return;
  }

  if (
    roundTimerActive &&
    roundEndsAt !== null &&
    Date.now() >= roundEndsAt
  ) {
    // Disqualify invited candidates who did NOT verify their code before time expired
    const kept: InvitedCandidate[] = [];
    for (const candidate of invitedCandidates) {
      const lb = likeLeaderboard.get(candidate.key);
      if (lb?.verified || seatedKeys.has(candidate.key)) {
        kept.push(candidate);
      } else if (lb) {
        lb.disqualified = true;
      }
    }
    invitedCandidates = kept;
    roundTimerActive = false;
    roundEndsAt = null;

    // Pick next top liker(s) to replace removed candidates
    const missing = Math.max(0, needed - invitedCandidates.length);
    const exclude = new Set<string>([
      ...seatedKeys,
      ...invitedCandidates.map((c) => c.key),
    ]);
    const replacements = getEligibleReplacementLikers(exclude, missing);

    if (replacements.length > 0) {
      invitedCandidates.push(...replacements);
      waitingForReplacement = false;
      announcementCounter += 1;
      const ev: ReplacementAnnouncement = {
        id: announcementCounter,
        names: replacements.map((c) => c.name),
      };
      announcementEvent = ev;
      replacementEvent = ev;
    } else if (missing > 0) {
      waitingForReplacement = true;
    }
  }
}

function recordLike(
  userKey: string,
  name: string,
  avatarUrl: string | null,
  count: number
) {
  const key = normalizeUserKey(userKey || name);
  const cleanName = name.trim() || 'TikTok İzleyici';
  const existing = likeLeaderboard.get(key);
  const now = Date.now();

  if (existing) {
    existing.likes += Math.max(1, count);
    existing.name = cleanName;
    if (avatarUrl) existing.avatarUrl = avatarUrl;
    existing.lastUpdatedAt = now;
  } else {
    likeLeaderboard.set(key, {
      key,
      name: cleanName,
      avatarUrl: avatarUrl || '',
      likes: Math.max(1, count),
      votes: 0,
      disqualified: false,
      verified: false,
      joinedWaiting: false,
      lastUpdatedAt: now,
    });
  }

  // Update likes count only if already seated after verified profile tap
  const seated = seatedPlayers.find(
    (p) => p.key === key && p.verified && p.joinedWaiting
  );
  if (seated) {
    const entry = likeLeaderboard.get(key);
    if (entry) {
      seated.likes = entry.likes;
      if (avatarUrl) seated.avatarUrl = avatarUrl;
    }
  }

  // Track invited top-liker candidates WITHOUT seating them at the table
  syncInvitedCandidates();
}

function markPlayerVerified(
  userKey: string,
  name: string,
  avatarUrl: string | null,
  forceSeat = false
): boolean {
  const key = normalizeUserKey(userKey || name);
  const cleanName = name.trim() || 'TikTok Oyuncu';
  const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));

  // First check if already in active seats
  const seatedMatch = seatedPlayers.find(
    (p) =>
      p.key === key || p.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (seatedMatch) {
    seatedMatch.verified = true;
    if (avatarUrl) seatedMatch.avatarUrl = avatarUrl;
    const lbEntry = likeLeaderboard.get(seatedMatch.key);
    if (lbEntry) {
      lbEntry.verified = true;
      if (avatarUrl) lbEntry.avatarUrl = avatarUrl;
    }
    evaluateRoundExpiry();
    return true;
  }

  // If seats have room (or like ranking disabled or admin test), seat this verified player
  if (
    forceSeat ||
    !adminSettings.likeRankingEnabled ||
    seatedPlayers.length < maxSeats
  ) {
    const takenSeats = new Set(seatedPlayers.map((p) => p.seatId));
    const nextSeat =
      SEAT_ORDER.slice(0, maxSeats).find((s) => !takenSeats.has(s)) ||
      (forceSeat ? SEAT_ORDER[seatedPlayers.length % maxSeats] : undefined);

    if (!nextSeat) return false;

    const lbEntry = likeLeaderboard.get(key);
    const likes = lbEntry?.likes ?? 0;

    if (lbEntry) {
      lbEntry.verified = true;
      lbEntry.disqualified = false;
      if (avatarUrl) lbEntry.avatarUrl = avatarUrl;
    } else {
      likeLeaderboard.set(key, {
        key,
        name: cleanName,
        avatarUrl: avatarUrl || '',
        likes,
        votes: 0,
        disqualified: false,
        verified: true,
        joinedWaiting: true,
        lastUpdatedAt: Date.now(),
      });
    }

    // Seat only when verified player explicitly tapped their profile picture (forceSeat = true)
    if (forceSeat && seatedPlayers.length < maxSeats) {
      seatedPlayers.push({
        seatId: nextSeat,
        key,
        name: cleanName,
        avatarUrl: avatarUrl || lbEntry?.avatarUrl || '',
        likes,
        votes: lbEntry?.votes ?? 0,
        verified: true,
        joinedWaiting: true,
        joinedAt: Date.now(),
      });
      evaluateRoundExpiry();
      return true;
    }

    evaluateRoundExpiry();
    return false;
  }

  return false;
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

function awardVotesFromComment(
  voterKey: string,
  voterAuthor: string,
  commentText: string
) {
  const cleanVoter = normalizeUserKey(voterKey || voterAuthor);
  if (!cleanVoter) return;

  for (const player of seatedPlayers) {
    if (commentMentionsPlayerName(commentText, player.name)) {
      const dedupKey = `${cleanVoter}::${player.key}`;
      if (!voteHistory.has(dedupKey)) {
        voteHistory.add(dedupKey);
        player.votes = (player.votes || 0) + 1;
        const lb = likeLeaderboard.get(player.key);
        if (lb) lb.votes = player.votes;
      }
    }
  }

  for (const entry of likeLeaderboard.values()) {
    if (commentMentionsPlayerName(commentText, entry.name)) {
      const dedupKey = `${cleanVoter}::${entry.key}`;
      if (!voteHistory.has(dedupKey)) {
        voteHistory.add(dedupKey);
        entry.votes = (entry.votes || 0) + 1;
      }
    }
  }
}

function processIncomingComment(
  userKey: string,
  author: string,
  text: string,
  avatarUrl: string | null,
  targetCode?: string | null,
  isAdminTest = false
) {
  const now = Date.now();
  const comment: StoredComment = {
    id: `tt-${now}-${Math.floor(Math.random() * 10000)}`,
    author,
    text,
    avatarUrl,
    createdAt: now,
  };
  liveComments.push(comment);
  if (liveComments.length > 50) {
    liveComments.shift();
  }

  pushStreamEvent({
    id: comment.id,
    type: 'comment',
    author,
    text,
    avatarUrl,
    createdAt: now,
  });

  pushDiagnosticLog('comment', `Yorum geldi: ${author} → "${text}"`);

  awardVotesFromComment(userKey, author, text);

  const fourDigitMatches = extractFourDigitCodes(text);
  let matchedEntry: IssuedCodeEntry | null = null;

  for (const candidate of fourDigitMatches) {
    const entry = issuedCodes.get(candidate);
    if (
      entry &&
      !entry.used &&
      now <= entry.expiresAt &&
      entry.status === 'pending'
    ) {
      matchedEntry = entry;
      break;
    }
  }

  if (matchedEntry) {
    matchedEntry.used = true;
    matchedEntry.matchedAt = now;
    matchedEntry.status = 'checking';
    matchedEntry.userKey = userKey;
    matchedEntry.author = author;
    matchedEntry.avatarUrl = avatarUrl;
    matchedEntry.checkingStartedAt = now;
    matchedEntry.resolvedStatus = 'verified';

    pushDiagnosticLog(
      'matched',
      `Eşleşti: ${author} (${matchedEntry.code})`
    );

    // Do NOT seat yet — player ONLY sits down after tapping their profile picture on Link screen!
    const lbEntry = likeLeaderboard.get(normalizeUserKey(userKey || author));
    if (lbEntry) {
      lbEntry.verified = true;
      if (avatarUrl) lbEntry.avatarUrl = avatarUrl;
    }

    return {
      matched: true as const,
      code: matchedEntry.code,
      sessionId: matchedEntry.sessionId,
    };
  }

  if (fourDigitMatches.length > 0) {
    pushDiagnosticLog(
      'unmatched',
      `Eşleşmedi: ${author} (${fourDigitMatches.join(', ')})`
    );
  }

  // Wrong or unrecognized code: leave every player's link page completely unchanged.
  return { matched: false as const, code: null, sessionId: null };
}

function getLatestActiveCode(): string | null {
  const now = Date.now();
  let latest: IssuedCodeEntry | null = null;
  for (const entry of issuedCodes.values()) {
    if (now > entry.expiresAt) continue;
    if (!latest || entry.createdAt > latest.createdAt) {
      latest = entry;
    }
  }
  return latest?.code ?? null;
}

function generateUniqueFourDigitCode(): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const existing = issuedCodes.get(code);
    if (!existing || Date.now() > existing.expiresAt) {
      return code;
    }
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

function resolveCodeState(entry: IssuedCodeEntry): IssuedCodeEntry {
  const now = Date.now();
  if (
    entry.status === 'checking' &&
    entry.checkingStartedAt !== null &&
    now - entry.checkingStartedAt >= CHECK_DURATION_MS
  ) {
    entry.status = 'verified';
  }
  return entry;
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

async function disconnectTikTokStream(userInitiated = false) {
  if (userInitiated) {
    shouldStayConnected = false;
    reconnectAttempts = 0;
    clearReconnectTimer();
  }
  if (activeTikTokConnection) {
    try {
      activeTikTokConnection.disconnect();
    } catch {
      // ignore disconnect errors
    }
    activeTikTokConnection = null;
  }
  tikTokConnected = false;
  tikTokConnecting = false;
}

function createTikTokListener(username: string): TikTokLiveConnection {
  const connection = new TikTokLiveConnection(username, {
    processInitialData: false,
  });

  connection.on(WebcastEvent.CHAT, (data: unknown) => {
    const msg = data as {
      comment?: string;
      content?: string;
      user?: {
        uniqueId?: string;
        displayId?: string;
        nickname?: string;
        profilePicture?: { url?: string[]; urlList?: string[] };
        avatarThumb?: { url?: string[]; urlList?: string[] };
        avatarMedium?: { url?: string[]; urlList?: string[] };
        avatarLarge?: { url?: string[]; urlList?: string[] };
      };
    };
    const handle = msg.user?.uniqueId || msg.user?.displayId || '';
    const author = msg.user?.nickname || handle || 'TikTok İzleyici';
    const userKey = handle || author;
    const avatarUrl = extractUserAvatar(msg.user);
    const text = String(msg.comment || msg.content || '').trim();
    if (text) {
      processIncomingComment(userKey, author, text, avatarUrl);
    }
  });

  connection.on(WebcastEvent.LIKE, (data: unknown) => {
    const msg = data as {
      likeCount?: number;
      user?: {
        uniqueId?: string;
        displayId?: string;
        nickname?: string;
        profilePicture?: { url?: string[]; urlList?: string[] };
        avatarThumb?: { url?: string[]; urlList?: string[] };
        avatarMedium?: { url?: string[]; urlList?: string[] };
        avatarLarge?: { url?: string[]; urlList?: string[] };
      };
    };
    const handle = msg.user?.uniqueId || msg.user?.displayId || '';
    const author = msg.user?.nickname || handle || 'TikTok İzleyici';
    const userKey = handle || author;
    const avatarUrl = extractUserAvatar(msg.user);
    const count = msg.likeCount ?? 1;
    recordLike(userKey, author, avatarUrl, count);
    pushStreamEvent({
      id: `like-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      type: 'like',
      author,
      text: `${count} beğeni gönderdi`,
      avatarUrl,
      count,
      createdAt: Date.now(),
    });
  });

  connection.on(WebcastEvent.GIFT, (data: unknown) => {
    const msg = data as {
      repeatCount?: number;
      giftDetails?: { giftName?: string };
      user?: {
        uniqueId?: string;
        displayId?: string;
        nickname?: string;
        profilePicture?: { url?: string[]; urlList?: string[] };
        avatarThumb?: { url?: string[]; urlList?: string[] };
        avatarMedium?: { url?: string[]; urlList?: string[] };
        avatarLarge?: { url?: string[]; urlList?: string[] };
      };
    };
    const handle = msg.user?.uniqueId || msg.user?.displayId || '';
    const author = msg.user?.nickname || handle || 'TikTok İzleyici';
    const avatarUrl = extractUserAvatar(msg.user);
    const giftName = msg.giftDetails?.giftName || 'Hediye';
    const count = msg.repeatCount ?? 1;
    pushStreamEvent({
      id: `gift-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      type: 'gift',
      author,
      text: `${count}x ${giftName} gönderdi`,
      avatarUrl,
      count,
      createdAt: Date.now(),
    });
  });

  connection.on(WebcastEvent.STREAM_END, () => {
    if (activeTikTokConnection !== connection) return;
    shouldStayConnected = false;
    clearReconnectTimer();
    tikTokConnected = false;
    tikTokConnecting = false;
    tikTokError = 'Canlı yayın sona erdi.';
  });

  connection.on(ControlEvent.DISCONNECTED, () => {
    if (activeTikTokConnection !== connection) return;
    tikTokConnected = false;
    tikTokConnecting = false;
    if (shouldStayConnected && tikTokUsername && reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      reconnectAttempts += 1;
      clearReconnectTimer();
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (!shouldStayConnected || !tikTokUsername || tikTokConnected) return;
        tikTokConnecting = true;
        const retryConn = createTikTokListener(tikTokUsername);
        activeTikTokConnection = retryConn;
        retryConn
          .connect()
          .then(() => {
            if (activeTikTokConnection !== retryConn) return;
            tikTokConnected = true;
            tikTokConnecting = false;
            tikTokError = null;
            reconnectAttempts = 0;
          })
          .catch(() => {
            if (activeTikTokConnection !== retryConn) return;
            tikTokConnected = false;
            tikTokConnecting = false;
          });
      }, 4000);
    }
  });

  return connection;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // Owner Settings API
  app.get('/api/admin/settings', (_req: Request, res: Response) => {
    res.json(adminSettings);
  });

  app.post('/api/admin/settings', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Partial<AdminSettings>;
    if (
      typeof body.codeDurationSeconds === 'number' &&
      Number.isFinite(body.codeDurationSeconds)
    ) {
      adminSettings.codeDurationSeconds = Math.max(
        10,
        Math.min(300, Math.round(body.codeDurationSeconds))
      );
    }
    if (
      typeof body.countdownSeconds === 'number' &&
      Number.isFinite(body.countdownSeconds)
    ) {
      adminSettings.countdownSeconds = Math.max(
        5,
        Math.min(300, Math.round(body.countdownSeconds))
      );
    }
    if (
      typeof body.selectedPlayerCount === 'number' &&
      Number.isFinite(body.selectedPlayerCount)
    ) {
      adminSettings.selectedPlayerCount = Math.max(
        1,
        Math.min(4, Math.round(body.selectedPlayerCount))
      );
    }
    if (typeof body.voiceEnabled === 'boolean') {
      adminSettings.voiceEnabled = body.voiceEnabled;
    }
    if (typeof body.likeRankingEnabled === 'boolean') {
      adminSettings.likeRankingEnabled = body.likeRankingEnabled;
    }
    fillSeatsFromLeaderboard();
    res.json(adminSettings);
  });

  // Issue or restore a single-use 4-digit code tied to this specific player session.
  // Matched codes (checking/verified before entering waiting room) are NEVER wiped by refreshes.
  app.post('/api/code/issue', (req: Request, res: Response) => {
    const now = Date.now();
    const body = (req.body ?? {}) as { sessionId?: string; forceNew?: boolean };
    const rawSessionId = String(body.sessionId || '').trim();
    const forceNew = Boolean(body.forceNew);
    const sessionId =
      rawSessionId || `p-${now}-${Math.floor(Math.random() * 100000)}`;

    // Cleanup only truly stale entries; keep matched codes for 60 minutes!
    for (const [key, item] of issuedCodes.entries()) {
      const isMatchedUnjoined =
        (item.status === 'checking' || item.status === 'verified') &&
        !item.enteredWaiting;
      if (isMatchedUnjoined) {
        const refTime = item.matchedAt ?? item.createdAt;
        if (now - refTime > MATCH_RETENTION_MS) {
          issuedCodes.delete(key);
        }
      } else if (now - item.expiresAt > 5 * 60_000) {
        issuedCodes.delete(key);
      }
    }

    // Restore existing matched or active pending code for this session unless forceNew
    if (!forceNew && rawSessionId) {
      let matchedEntry: IssuedCodeEntry | null = null;
      let activePending: IssuedCodeEntry | null = null;

      for (const item of issuedCodes.values()) {
        if (item.sessionId !== rawSessionId) continue;
        resolveCodeState(item);
        if (
          (item.status === 'checking' || item.status === 'verified') &&
          !item.enteredWaiting
        ) {
          if (
            !matchedEntry ||
            (item.matchedAt ?? item.createdAt) >
              (matchedEntry.matchedAt ?? matchedEntry.createdAt)
          ) {
            matchedEntry = item;
          }
        } else if (item.status === 'pending' && now <= item.expiresAt) {
          if (!activePending || item.createdAt > activePending.createdAt) {
            activePending = item;
          }
        }
      }

      if (matchedEntry) {
        res.json({
          code: matchedEntry.code,
          sessionId: matchedEntry.sessionId,
          expiresAt: matchedEntry.expiresAt,
          ttlSeconds: Math.max(
            0,
            Math.ceil((matchedEntry.expiresAt - now) / 1000)
          ),
          status: matchedEntry.status,
          author: matchedEntry.author,
          avatarUrl: matchedEntry.avatarUrl,
          matchedAt: matchedEntry.matchedAt,
          restored: true,
        });
        return;
      }

      if (activePending) {
        res.json({
          code: activePending.code,
          sessionId: activePending.sessionId,
          expiresAt: activePending.expiresAt,
          ttlSeconds: Math.max(
            1,
            Math.ceil((activePending.expiresAt - now) / 1000)
          ),
          status: 'pending',
          author: null,
          avatarUrl: null,
          restored: true,
        });
        return;
      }
    }

    // Clear older unused pending codes for this same session when issuing a brand-new code
    if (rawSessionId) {
      for (const [key, item] of issuedCodes.entries()) {
        if (
          item.sessionId === rawSessionId &&
          !item.used &&
          item.status === 'pending'
        ) {
          issuedCodes.delete(key);
        }
      }
    }

    const ttlSeconds = adminSettings.codeDurationSeconds;
    const code = generateUniqueFourDigitCode();
    const entry: IssuedCodeEntry = {
      code,
      sessionId,
      userKey: null,
      createdAt: now,
      expiresAt: now + ttlSeconds * 1000,
      matchedAt: null,
      enteredWaiting: false,
      used: false,
      status: 'pending',
      author: null,
      avatarUrl: null,
      checkingStartedAt: null,
      resolvedStatus: null,
    };
    issuedCodes.set(code, entry);
    pushDiagnosticLog('code_saved', `Kod kaydedildi: ${entry.code}`);

    res.json({
      code: entry.code,
      sessionId: entry.sessionId,
      expiresAt: entry.expiresAt,
      ttlSeconds,
      status: 'pending',
      restored: false,
    });
  });

  // Check current verification state of a specific player's issued code
  app.get('/api/code/status', (req: Request, res: Response) => {
    const code = String(req.query.code || '').trim();
    const sessionId = String(req.query.sessionId || '').trim();
    if (!code) {
      res.status(400).json({ valid: false, status: 'invalid' });
      return;
    }

    const entry = issuedCodes.get(code);
    if (!entry || (sessionId && entry.sessionId !== sessionId)) {
      res.json({
        valid: false,
        status: 'pending',
        author: null,
        avatarUrl: null,
      });
      return;
    }

    resolveCodeState(entry);

    // Only expire if NO valid comment matched before expiresAt
    if (entry.status === 'pending' && Date.now() > entry.expiresAt) {
      res.json({
        valid: false,
        status: 'expired',
        author: null,
        avatarUrl: null,
      });
      return;
    }

    res.json({
      valid: entry.status === 'verified',
      status: entry.status,
      code: entry.code,
      sessionId: entry.sessionId,
      author: entry.author,
      avatarUrl: entry.avatarUrl,
      matchedAt: entry.matchedAt,
      expiresAt: entry.expiresAt,
    });
  });

  // Lightweight TikTok listener connection status visible on every page
  app.get('/api/tiktok/status', (_req: Request, res: Response) => {
    res.json({
      connected: tikTokConnected,
      connecting: tikTokConnecting,
      username: tikTokUsername,
      error: tikTokError,
    });
  });

  // Owner-only diagnostic log endpoint (never fetched or rendered for normal players)
  app.get('/api/admin/logs', (_req: Request, res: Response) => {
    res.json({ logs: diagnosticLogs.slice(-20) });
  });

  // Connect to a real TikTok Live stream by username
  app.post('/api/tiktok/connect', async (req: Request, res: Response) => {
    const rawUsername = String(
      (req.body as { username?: string } | undefined)?.username || ''
    )
      .trim()
      .replace(/^@+/, '');

    if (!rawUsername) {
      res.status(400).json({
        ok: false,
        connected: false,
        error: 'Lütfen TikTok kullanıcı adını yazınız.',
      });
      return;
    }

    await disconnectTikTokStream(false);
    clearReconnectTimer();
    reconnectAttempts = 0;
    shouldStayConnected = true;
    tikTokUsername = rawUsername;
    tikTokConnecting = true;
    tikTokError = null;

    const connection = createTikTokListener(rawUsername);
    activeTikTokConnection = connection;

    try {
      await connection.connect();
      tikTokConnected = true;
      tikTokConnecting = false;
      tikTokError = null;
      res.json({
        ok: true,
        connected: true,
        username: rawUsername,
      });
    } catch (err) {
      shouldStayConnected = false;
      tikTokConnected = false;
      tikTokConnecting = false;
      const detail =
        err instanceof Error && err.message
          ? err.message
          : 'Canlı yayına bağlanılamadı';
      tikTokError = detail;
      res.status(200).json({
        ok: false,
        connected: false,
        username: rawUsername,
        error: `Yayına bağlanılamadı (${rawUsername} şu an canlı yayında olmayabilir).`,
      });
    }
  });

  app.post('/api/tiktok/disconnect', async (_req: Request, res: Response) => {
    await disconnectTikTokStream(true);
    tikTokError = null;
    res.json({ ok: true, connected: false });
  });

  app.post('/api/tiktok/reset-seats', (_req: Request, res: Response) => {
    seatedPlayers = [];
    invitedCandidates = [];
    initialAnnouncementDone = false;
    waitingForReplacement = false;
    likeLeaderboard.clear();
    voteHistory.clear();
    roundEndsAt = null;
    roundTimerActive = false;
    announcementEvent = null;
    replacementEvent = null;
    res.json({ ok: true, seatedPlayers: [] });
  });

  // Record a verified player tapping their profile to enter the Waiting Room and seat them on Broadcast
  app.post('/api/tiktok/enter-waiting', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      code?: string;
      sessionId?: string;
      name?: string;
      avatarUrl?: string;
      isAdminTest?: boolean;
    };
    const code = String(body.code || '').trim();
    const sessionId = String(body.sessionId || '').trim();
    const isAdminTest = Boolean(body.isAdminTest);
    const matchedCodeEntry = code ? issuedCodes.get(code) : undefined;
    const validEntry =
      matchedCodeEntry &&
      (matchedCodeEntry.status === 'verified' ||
        matchedCodeEntry.status === 'checking') &&
      (!sessionId || matchedCodeEntry.sessionId === sessionId)
        ? matchedCodeEntry
        : undefined;

    // Strictly reject seating anyone who has not verified a code (except explicit admin test button)
    if (!validEntry && !isAdminTest) {
      res.status(403).json({
        ok: false,
        error: 'Önce kodunuzu yoruma yazıp doğrulamalısınız.',
      });
      return;
    }

    if (validEntry) {
      validEntry.enteredWaiting = true;
    }

    const name = String(validEntry?.author || body.name || '').trim();
    const avatarUrl =
      (validEntry?.avatarUrl || body.avatarUrl || '').trim() || null;
    if (!name) {
      res.status(400).json({ ok: false });
      return;
    }

    const key = normalizeUserKey(validEntry?.userKey || name);
    let seated = seatedPlayers.find(
      (p) => p.key === key || p.name.toLowerCase() === name.toLowerCase()
    );
    if (!seated) {
      markPlayerVerified(key, name, avatarUrl, true);
      seated = seatedPlayers.find(
        (p) => p.key === key || p.name.toLowerCase() === name.toLowerCase()
      );
    }
    if (seated) {
      seated.verified = true;
      seated.joinedWaiting = true;
      seated.name = name;
      if (avatarUrl) seated.avatarUrl = avatarUrl;
    }
    const lbEntry = likeLeaderboard.get(key);
    if (lbEntry) {
      lbEntry.verified = true;
      lbEntry.joinedWaiting = true;
      if (avatarUrl) lbEntry.avatarUrl = avatarUrl;
    }

    res.json({ ok: true, seatedPlayers });
  });

  // Start broadcast countdown timer ONLY AFTER speech announcement finishes
  app.post('/api/broadcast/start-round-timer', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { announcementId?: number };
    const reqId =
      typeof body.announcementId === 'number' ? body.announcementId : undefined;
    const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));
    const verifiedSeated = getVerifiedSeatedPlayers();

    if (
      !roundTimerActive &&
      invitedCandidates.length > 0 &&
      verifiedSeated.length < maxSeats &&
      (reqId === undefined || announcementEvent?.id === reqId)
    ) {
      roundEndsAt = Date.now() + adminSettings.countdownSeconds * 1000;
      roundTimerActive = true;
    }

    res.json({
      ok: true,
      roundTimerActive,
      roundSecondsLeft:
        roundTimerActive && roundEndsAt !== null
          ? Math.max(0, Math.ceil((roundEndsAt - Date.now()) / 1000))
          : adminSettings.countdownSeconds,
    });
  });

  // Start or refresh broadcast selection countdown explicitly
  app.post('/api/broadcast/start-round', (_req: Request, res: Response) => {
    fillSeatsFromLeaderboard();
    res.json({
      ok: true,
      seatedPlayers,
      roundTimerActive,
      roundSecondsLeft:
        roundTimerActive && roundEndsAt !== null
          ? Math.max(0, Math.ceil((roundEndsAt - Date.now()) / 1000))
          : adminSettings.countdownSeconds,
    });
  });

  // Receive TikTok like event
  app.post('/api/tiktok/like', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      author?: string;
      count?: number;
      avatarUrl?: string;
    };
    const author = String(body.author || '').trim();
    const count = Number(body.count) || 1;
    const avatarUrl = body.avatarUrl ? String(body.avatarUrl).trim() : null;
    if (!author) {
      res.status(400).json({ ok: false });
      return;
    }
    recordLike(author, author, avatarUrl, count);
    pushStreamEvent({
      id: `like-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      type: 'like',
      author,
      text: `${count} beğeni gönderdi`,
      avatarUrl,
      count,
      createdAt: Date.now(),
    });
    res.json({ ok: true, seatedPlayers });
  });

  // Receive real TikTok live comments (or owner test comment)
  app.post('/api/tiktok/comment', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      author?: string;
      text?: string;
      avatarUrl?: string;
      targetCode?: string;
      isAdminTest?: boolean;
    };

    const author =
      String(body.author || 'TikTok Oyuncu').trim() || 'TikTok Oyuncu';
    const text = String(body.text || '').trim();
    const avatarUrl = body.avatarUrl ? String(body.avatarUrl).trim() : null;
    const targetCode = body.targetCode ? String(body.targetCode).trim() : null;
    const isAdminTest = Boolean(body.isAdminTest);

    if (!text) {
      res.status(400).json({ ok: false, error: 'Comment text is required' });
      return;
    }

    const result = processIncomingComment(
      author,
      author,
      text,
      avatarUrl,
      targetCode,
      isAdminTest
    );
    if (result.matched) {
      res.json({
        ok: true,
        matched: true,
        status: 'checking',
        code: result.code,
        author,
        avatarUrl,
      });
      return;
    }

    res.json({
      ok: true,
      matched: false,
      status: 'ignored',
    });
  });

  app.get('/api/tiktok/comments', (_req: Request, res: Response) => {
    res.json({ comments: liveComments.slice(-20) });
  });

  app.get('/api/tiktok/stream-state', (_req: Request, res: Response) => {
    evaluateRoundExpiry();

    const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));
    const verifiedSeated = getVerifiedSeatedPlayers();
    const allJoinedWaiting =
      verifiedSeated.length >= maxSeats &&
      verifiedSeated.slice(0, maxSeats).every((p) => p.verified && p.joinedWaiting);

    const rawSecondsLeft =
      roundTimerActive && roundEndsAt !== null
        ? Math.max(0, Math.ceil((roundEndsAt - Date.now()) / 1000))
        : adminSettings.countdownSeconds;

    // EN ÇOK OY strictly lists ONLY players actually seated at the table (never likers)
    const voteLeaderboard = verifiedSeated
      .map((p) => ({
        seatId: p.seatId,
        key: p.key,
        name: p.name,
        avatarUrl: p.avatarUrl,
        votes: p.votes || 0,
      }))
      .sort((a, b) => b.votes - a.votes)
      .slice(0, 4);

    res.json({
      connected: tikTokConnected,
      connecting: tikTokConnecting,
      username: tikTokUsername,
      error: tikTokError,
      events: streamEvents.slice(-12),
      seatedPlayers: verifiedSeated,
      invitedCandidates,
      likeLeaderboard: getSortedLeaderboard().slice(0, 15),
      voteLeaderboard,
      roundSecondsLeft: rawSecondsLeft,
      roundTimerActive,
      announcementEvent,
      replacementEvent,
      allJoinedWaiting,
      latestActiveCode: getLatestActiveCode(),
      settings: adminSettings,
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
