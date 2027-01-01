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
  createdAt: number;
  expiresAt: number;
  used: boolean;
  status: 'pending' | 'checking' | 'verified' | 'rejected';
  author: string | null;
  avatarUrl: string | null;
  checkingStartedAt: number | null;
  resolvedStatus: 'verified' | 'rejected' | null;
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
const likeLeaderboard = new Map<string, LikeLeaderboardEntry>();
const voteHistory = new Set<string>();
let seatedPlayers: SeatedBroadcastPlayer[] = [];
let roundEndsAt: number | null = null;
let replacementEvent: ReplacementAnnouncement | null = null;

let activeTikTokConnection: TikTokLiveConnection | null = null;
let tikTokConnected = false;
let tikTokConnecting = false;
let tikTokUsername = '';
let tikTokError: string | null = null;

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
  const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));
  const newlySeatedNames: string[] = [];

  if (!adminSettings.likeRankingEnabled) {
    return newlySeatedNames;
  }

  const seatedKeys = new Set(seatedPlayers.map((p) => p.key));
  const takenSeats = new Set(seatedPlayers.map((p) => p.seatId));
  const ranked = getSortedLeaderboard().filter(
    (entry) => !entry.disqualified && !seatedKeys.has(entry.key)
  );

  for (const candidate of ranked) {
    if (seatedPlayers.length >= maxSeats) break;
    const nextSeat = SEAT_ORDER.slice(0, maxSeats).find((s) => !takenSeats.has(s));
    if (!nextSeat) break;

    takenSeats.add(nextSeat);
    seatedKeys.add(candidate.key);
    seatedPlayers.push({
      seatId: nextSeat,
      key: candidate.key,
      name: candidate.name,
      avatarUrl: candidate.avatarUrl,
      likes: candidate.likes,
      votes: 0,
      verified: candidate.verified,
      joinedWaiting: candidate.joinedWaiting,
      joinedAt: Date.now(),
    });
    newlySeatedNames.push(candidate.name);
  }

  if (
    seatedPlayers.length > 0 &&
    roundEndsAt === null &&
    seatedPlayers.some((p) => !p.verified)
  ) {
    roundEndsAt = Date.now() + adminSettings.countdownSeconds * 1000;
  }

  return newlySeatedNames;
}

function evaluateRoundExpiry() {
  const maxSeats = Math.max(1, Math.min(4, adminSettings.selectedPlayerCount));
  const allVerified =
    seatedPlayers.length >= maxSeats &&
    seatedPlayers.slice(0, maxSeats).every((p) => p.verified);

  if (allVerified) {
    roundEndsAt = null;
    return;
  }

  if (roundEndsAt === null || seatedPlayers.length === 0) {
    return;
  }

  if (Date.now() < roundEndsAt) {
    return;
  }

  // Time expired: eliminate players who did not comment the code in time, keep verified players
  const remainingVerified: SeatedBroadcastPlayer[] = [];
  for (const seat of seatedPlayers) {
    if (seat.verified) {
      remainingVerified.push(seat);
    } else {
      const lbEntry = likeLeaderboard.get(seat.key);
      if (lbEntry) {
        lbEntry.disqualified = true;
      }
    }
  }
  seatedPlayers = remainingVerified;

  // Fill empty seats from 5th, 6th, 7th... top likers
  roundEndsAt = null;
  const replacements = fillSeatsFromLeaderboard();

  if (replacements.length > 0) {
    replacementEvent = {
      id: Date.now(),
      names: replacements,
    };
  }

  if (seatedPlayers.some((p) => !p.verified)) {
    roundEndsAt = Date.now() + adminSettings.countdownSeconds * 1000;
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
      disqualified: false,
      verified: false,
      joinedWaiting: false,
      lastUpdatedAt: now,
    });
  }

  // Update likes count if already seated
  const seated = seatedPlayers.find((p) => p.key === key);
  if (seated) {
    const entry = likeLeaderboard.get(key);
    if (entry) {
      seated.likes = entry.likes;
      if (avatarUrl) seated.avatarUrl = avatarUrl;
    }
  }

  fillSeatsFromLeaderboard();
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
        disqualified: false,
        verified: true,
        joinedWaiting: false,
        lastUpdatedAt: Date.now(),
      });
    }

    // If forceSeat replaced an existing seat or fills open seat
    if (seatedPlayers.length < maxSeats) {
      seatedPlayers.push({
        seatId: nextSeat,
        key,
        name: cleanName,
        avatarUrl: avatarUrl || lbEntry?.avatarUrl || '',
        likes,
        votes: 0,
        verified: true,
        joinedWaiting: false,
        joinedAt: Date.now(),
      });
    }
    evaluateRoundExpiry();
    return true;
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
  if (!cleanVoter || seatedPlayers.length === 0) return;

  for (const player of seatedPlayers) {
    if (commentMentionsPlayerName(commentText, player.name)) {
      const dedupKey = `${cleanVoter}::${player.key}`;
      if (!voteHistory.has(dedupKey)) {
        voteHistory.add(dedupKey);
        player.votes = (player.votes || 0) + 1;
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

  awardVotesFromComment(userKey, author, text);

  const fourDigitMatches = text.match(/\b\d{4}\b/g) || [];
  let matchedEntry: IssuedCodeEntry | null = null;

  for (const candidate of fourDigitMatches) {
    const entry = issuedCodes.get(candidate);
    if (
      entry &&
      !entry.used &&
      now <= entry.expiresAt &&
      (entry.status === 'pending' ||
        (entry.status === 'checking' && entry.resolvedStatus === 'rejected'))
    ) {
      matchedEntry = entry;
      break;
    }
  }

  if (matchedEntry) {
    const accepted = markPlayerVerified(userKey, author, avatarUrl, isAdminTest);
    if (accepted) {
      matchedEntry.used = true;
      matchedEntry.status = 'checking';
      matchedEntry.author = author;
      matchedEntry.avatarUrl = avatarUrl;
      matchedEntry.checkingStartedAt = now;
      matchedEntry.resolvedStatus = 'verified';
      return { matched: true as const, code: matchedEntry.code };
    }
  }

  if (targetCode && fourDigitMatches.length > 0) {
    const targetEntry = issuedCodes.get(targetCode);
    if (targetEntry && !targetEntry.used && targetEntry.status === 'pending') {
      targetEntry.status = 'checking';
      targetEntry.checkingStartedAt = now;
      targetEntry.resolvedStatus = 'rejected';
    }
  }

  return { matched: false as const, code: null };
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
    entry.status = entry.resolvedStatus ?? 'rejected';
  }
  return entry;
}

async function disconnectTikTokStream() {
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

  // Issue a fresh single-use 4-digit code valid for configured codeDurationSeconds
  app.post('/api/code/issue', (_req: Request, res: Response) => {
    const now = Date.now();
    for (const [key, item] of issuedCodes.entries()) {
      if (now - item.expiresAt > 5 * 60_000) {
        issuedCodes.delete(key);
      }
    }

    const ttlSeconds = adminSettings.codeDurationSeconds;
    const code = generateUniqueFourDigitCode();
    const entry: IssuedCodeEntry = {
      code,
      createdAt: now,
      expiresAt: now + ttlSeconds * 1000,
      used: false,
      status: 'pending',
      author: null,
      avatarUrl: null,
      checkingStartedAt: null,
      resolvedStatus: null,
    };
    issuedCodes.set(code, entry);

    res.json({
      code: entry.code,
      expiresAt: entry.expiresAt,
      ttlSeconds,
    });
  });

  // Check current verification state of an issued code
  app.get('/api/code/status', (req: Request, res: Response) => {
    const code = String(req.query.code || '').trim();
    if (!code) {
      res.status(400).json({ valid: false, status: 'invalid' });
      return;
    }

    const entry = issuedCodes.get(code);
    if (!entry) {
      res.json({
        valid: false,
        status: 'pending',
        author: null,
        avatarUrl: null,
      });
      return;
    }

    resolveCodeState(entry);

    if (entry.status === 'pending' && Date.now() > entry.expiresAt) {
      res.json({
        valid: false,
        status: 'expired',
        author: null,
        avatarUrl: null,
      });
      return;
    }

    if (entry.status === 'rejected') {
      entry.status = 'pending';
      entry.checkingStartedAt = null;
      entry.resolvedStatus = null;
      res.json({
        valid: false,
        status: 'rejected',
        author: null,
        avatarUrl: null,
      });
      return;
    }

    res.json({
      valid: entry.status === 'verified',
      status: entry.status,
      author: entry.author,
      avatarUrl: entry.avatarUrl,
    });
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

    await disconnectTikTokStream();
    tikTokUsername = rawUsername;
    tikTokConnecting = true;
    tikTokError = null;

    const connection = new TikTokLiveConnection(rawUsername, {
      processInitialData: false,
    });
    activeTikTokConnection = connection;

    connection.on(WebcastEvent.CHAT, (data: unknown) => {
      const msg = data as {
        comment?: string;
        user?: {
          uniqueId?: string;
          nickname?: string;
          profilePicture?: { url?: string[] };
        };
      };
      const author =
        msg.user?.nickname || msg.user?.uniqueId || 'TikTok İzleyici';
      const userKey = msg.user?.uniqueId || author;
      const avatarUrl = msg.user?.profilePicture?.url?.[0] || null;
      const text = String(msg.comment || '').trim();
      if (text) {
        processIncomingComment(userKey, author, text, avatarUrl);
      }
    });

    connection.on(WebcastEvent.LIKE, (data: unknown) => {
      const msg = data as {
        likeCount?: number;
        user?: {
          uniqueId?: string;
          nickname?: string;
          profilePicture?: { url?: string[] };
        };
      };
      const author =
        msg.user?.nickname || msg.user?.uniqueId || 'TikTok İzleyici';
      const userKey = msg.user?.uniqueId || author;
      const avatarUrl = msg.user?.profilePicture?.url?.[0] || null;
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
          nickname?: string;
          profilePicture?: { url?: string[] };
        };
      };
      const author =
        msg.user?.nickname || msg.user?.uniqueId || 'TikTok İzleyici';
      const avatarUrl = msg.user?.profilePicture?.url?.[0] || null;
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
      tikTokConnected = false;
      tikTokConnecting = false;
      tikTokError = 'Canlı yayın sona erdi.';
    });

    connection.on(ControlEvent.DISCONNECTED, () => {
      tikTokConnected = false;
      tikTokConnecting = false;
    });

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
    await disconnectTikTokStream();
    tikTokError = null;
    res.json({ ok: true, connected: false });
  });

  app.post('/api/tiktok/reset-seats', (_req: Request, res: Response) => {
    seatedPlayers = [];
    likeLeaderboard.clear();
    voteHistory.clear();
    roundEndsAt = null;
    replacementEvent = null;
    res.json({ ok: true, seatedPlayers: [] });
  });

  // Record a verified player tapping their profile to enter the Waiting Room
  app.post('/api/tiktok/enter-waiting', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { name?: string; avatarUrl?: string };
    const name = String(body.name || '').trim();
    const avatarUrl = body.avatarUrl ? String(body.avatarUrl).trim() : null;
    if (!name) {
      res.status(400).json({ ok: false });
      return;
    }

    const key = normalizeUserKey(name);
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
      if (avatarUrl) seated.avatarUrl = avatarUrl;
    }
    const lbEntry = likeLeaderboard.get(key);
    if (lbEntry) {
      lbEntry.verified = true;
      lbEntry.joinedWaiting = true;
    }

    res.json({ ok: true, seatedPlayers });
  });

  // Start or refresh broadcast selection countdown explicitly
  app.post('/api/broadcast/start-round', (_req: Request, res: Response) => {
    fillSeatsFromLeaderboard();
    if (seatedPlayers.some((p) => !p.verified)) {
      roundEndsAt = Date.now() + adminSettings.countdownSeconds * 1000;
    }
    res.json({
      ok: true,
      seatedPlayers,
      roundSecondsLeft:
        roundEndsAt !== null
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
    const allJoinedWaiting =
      seatedPlayers.length >= maxSeats &&
      seatedPlayers.slice(0, maxSeats).every((p) => p.verified && p.joinedWaiting);

    const rawSecondsLeft =
      roundEndsAt !== null
        ? Math.max(0, Math.ceil((roundEndsAt - Date.now()) / 1000))
        : adminSettings.countdownSeconds;

    const voteLeaderboard = [...seatedPlayers]
      .sort((a, b) => (b.votes || 0) - (a.votes || 0))
      .map((p) => ({
        seatId: p.seatId,
        key: p.key,
        name: p.name,
        avatarUrl: p.avatarUrl,
        votes: p.votes || 0,
      }));

    res.json({
      connected: tikTokConnected,
      connecting: tikTokConnecting,
      username: tikTokUsername,
      error: tikTokError,
      events: streamEvents.slice(-12),
      seatedPlayers,
      likeLeaderboard: getSortedLeaderboard().slice(0, 15),
      voteLeaderboard,
      roundSecondsLeft: rawSecondsLeft,
      replacementEvent,
      allJoinedWaiting,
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
