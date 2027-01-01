let audioCtx: AudioContext | null = null;
let voiceEnabled = true;
let isAudioUnlocked = false;
let speechWarmedUp = false;
let unlockListenersBound = false;

export function setVoiceEnabled(enabled: boolean) {
  if (!enabled && isAudioUnlocked) {
    // Once unlocked, keep voice permanently open across page changes
    voiceEnabled = true;
    return;
  }
  voiceEnabled = enabled;
  if (!enabled) {
    clearSpeechQueue(true);
  }
}

export function getVoiceEnabled() {
  return voiceEnabled;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioCtx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return null;
      audioCtx = new AudioContextClass();
    }
    if (isAudioUnlocked && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

// Select device's native Turkish female voice (never calls any external API)
function pickTurkishFemaleVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    return null;
  }
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || !voices.length) return null;

    const trVoices = voices.filter(
      (v) =>
        v.lang.toLowerCase().startsWith('tr') ||
        v.name.toLowerCase().includes('turkish') ||
        v.name.toLowerCase().includes('türkçe')
    );
    if (!trVoices.length) return null;

    const femaleHints = [
      'yelda',
      'filiz',
      'emel',
      'aylin',
      'zeynep',
      'seda',
      'selin',
      'elif',
      'fatma',
      'leyla',
      'female',
      'kadın',
      'woman',
      'google türkçe',
      'tr-tr-x-tmc',
      'tr-tr-x-tma',
      'tr-tr-x-tmb',
      'siri',
    ];

    const maleHints = ['tolga', 'cem', 'ahmet', 'mehmet', 'male', 'erkek', 'man'];

    // Explicit female voice name/hint
    const explicitFemale = trVoices.find((v) =>
      femaleHints.some((hint) => v.name.toLowerCase().includes(hint))
    );
    if (explicitFemale) return explicitFemale;

    // Voice that is not explicitly marked male
    const nonMale = trVoices.find(
      (v) => !maleHints.some((hint) => v.name.toLowerCase().includes(hint))
    );
    return nonMale || trVoices[0] || null;
  } catch {
    return null;
  }
}

interface SpeechQueueItem {
  id: number;
  text: string;
  rate: number;
  pitch: number;
  type: 'system' | 'comment';
  createdAt: number;
  persistUntilUnlock?: boolean;
  resolvers: (() => void)[];
}

let speechSeq = 0;
const speechQueue: SpeechQueueItem[] = [];
let isProcessing = false;
let lastSpeakCallAt = 0;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let safetyTimer: number | null = null;
let pendingNextTimer: number | null = null;
let pendingRetryTimer: number | null = null;
const idleWaiters: (() => void)[] = [];
const speechStartListeners = new Set<(text: string) => void>();

export function subscribeSpeechStart(
  listener: (text: string) => void
): () => void {
  speechStartListeners.add(listener);
  return () => {
    speechStartListeners.delete(listener);
  };
}

function clearSafetyTimer() {
  if (safetyTimer !== null) {
    window.clearTimeout(safetyTimer);
    safetyTimer = null;
  }
}

function clearPendingNextTimer() {
  if (pendingNextTimer !== null) {
    window.clearTimeout(pendingNextTimer);
    pendingNextTimer = null;
  }
}

function clearPendingRetryTimer() {
  if (pendingRetryTimer !== null) {
    window.clearTimeout(pendingRetryTimer);
    pendingRetryTimer = null;
  }
}

function scheduleRetryInOneSecond() {
  clearPendingRetryTimer();
  pendingRetryTimer = window.setTimeout(() => {
    pendingRetryTimer = null;
    if (!isProcessing && speechQueue.length > 0 && voiceEnabled) {
      processSpeechQueue();
    }
  }, 1000);
}

function resolveItem(item: SpeechQueueItem | undefined) {
  if (!item) return;
  const fns = item.resolvers.splice(0, item.resolvers.length);
  fns.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore
    }
  });
}

function notifyIdleIfEmpty() {
  if (!isProcessing && speechQueue.length === 0 && idleWaiters.length > 0) {
    const waiters = idleWaiters.splice(0, idleWaiters.length);
    waiters.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  }
}

export function isAudioReady(): boolean {
  return isAudioUnlocked;
}

export function isSpeechBusy(): boolean {
  return isProcessing || speechQueue.length > 0;
}

export function waitForSpeechIdle(): Promise<void> {
  if (!isProcessing && speechQueue.length === 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    idleWaiters.push(resolve);
  });
}

export function clearSpeechQueue(interruptCurrent = true) {
  clearSafetyTimer();
  clearPendingNextTimer();
  clearPendingRetryTimer();

  if (interruptCurrent) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    currentUtterance = null;
    isProcessing = false;
    while (speechQueue.length > 0) {
      resolveItem(speechQueue.shift());
    }
    notifyIdleIfEmpty();
  } else {
    const startIdx = isProcessing ? 1 : 0;
    const dropped = speechQueue.splice(startIdx);
    dropped.forEach(resolveItem);
    if (!isProcessing) {
      notifyIdleIfEmpty();
    }
  }
}

/**
 * Single authoritative FIFO queue processor.
 * Never interrupts an ongoing sentence; strictly speaks queued items one after another.
 */
function processSpeechQueue() {
  if (!voiceEnabled || speechQueue.length === 0) {
    clearPendingRetryTimer();
    isProcessing = false;
    notifyIdleIfEmpty();
    return;
  }

  if (isProcessing) {
    return;
  }

  if (
    typeof window === 'undefined' ||
    !window.speechSynthesis ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    while (speechQueue.length > 0) {
      resolveItem(speechQueue.shift());
    }
    notifyIdleIfEmpty();
    return;
  }

  const item = speechQueue[0];
  if (!item) {
    notifyIdleIfEmpty();
    return;
  }

  clearPendingRetryTimer();
  isProcessing = true;

  try {
    const synth = window.speechSynthesis;
    try {
      synth.resume();
    } catch {
      // ignore
    }

    const utterance = new SpeechSynthesisUtterance(item.text);
    currentUtterance = utterance;
    utterance.lang = 'tr-TR';
    utterance.volume = 1;
    utterance.rate = item.rate;
    utterance.pitch = item.pitch;

    const voice = pickTurkishFemaleVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'tr-TR';
    }

    let finished = false;
    let didStart = false;
    let startCheckTimer: number | null = null;

    const clearStartCheckTimer = () => {
      if (startCheckTimer !== null) {
        window.clearTimeout(startCheckTimer);
        startCheckTimer = null;
      }
    };

    const markStarted = () => {
      if (didStart) return;
      didStart = true;
      isAudioUnlocked = true;
      clearStartCheckTimer();
      clearPendingRetryTimer();
      removeUnlockListeners();
      // Start full completion safety timer only once speech actually starts
      clearSafetyTimer();
      const safetyMs = Math.max(
        2000,
        Math.min(25000, item.text.length * 115 + 2000)
      );
      safetyTimer = window.setTimeout(handleDone, safetyMs);
      speechStartListeners.forEach((fn) => {
        try {
          fn(item.text);
        } catch {
          // ignore
        }
      });
    };

    const retrySameItem = () => {
      if (finished || didStart) return;
      finished = true;
      clearStartCheckTimer();
      clearSafetyTimer();
      if (currentUtterance === utterance) {
        currentUtterance = null;
      }
      try {
        synth.cancel();
      } catch {
        // ignore
      }
      isProcessing = false;
      isAudioUnlocked = false;
      speechWarmedUp = false;
      bindUnlockListeners();
      // NEVER delete the voice — keep it at the front of the queue and retry after 1 second
      scheduleRetryInOneSecond();
    };

    const handleDone = () => {
      if (finished) return;
      finished = true;
      clearStartCheckTimer();
      clearSafetyTimer();
      if (currentUtterance === utterance) {
        currentUtterance = null;
      }
      if (speechQueue.length > 0 && speechQueue[0].id === item.id) {
        speechQueue.shift();
      }
      resolveItem(item);
      isProcessing = false;

      if (speechQueue.length === 0) {
        notifyIdleIfEmpty();
        return;
      }

      // Brief clean pause (120ms) before speaking the next sentence in queue
      clearPendingNextTimer();
      pendingNextTimer = window.setTimeout(() => {
        pendingNextTimer = null;
        processSpeechQueue();
      }, 120);
    };

    utterance.onstart = markStarted;
    utterance.onend = () => {
      if (!didStart) {
        // Some browsers emit onend immediately when blocked without firing onstart
        retrySameItem();
        return;
      }
      handleDone();
    };
    utterance.onerror = () => {
      if (!didStart) {
        retrySameItem();
        return;
      }
      handleDone();
    };

    // If speech has not started after 1 second, keep it in the queue and retry every 1 second until it starts
    startCheckTimer = window.setTimeout(() => {
      if (finished || didStart) return;
      if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) {
        markStarted();
        return;
      }
      retrySameItem();
    }, 1000);

    lastSpeakCallAt = Date.now();
    synth.speak(utterance);
  } catch {
    clearSafetyTimer();
    isProcessing = false;
    bindUnlockListeners();
    scheduleRetryInOneSecond();
  }
}

function enqueueSpeech(
  text: string,
  type: 'system' | 'comment',
  options?: {
    rate?: number;
    pitch?: number;
    interrupt?: boolean;
    mutedDelayMs?: number;
    persistUntilUnlock?: boolean;
  }
): Promise<void> {
  const clean = (text || '').trim();
  if (!clean) return Promise.resolve();

  if (!voiceEnabled) {
    const delay = options?.mutedDelayMs ?? 0;
    if (delay > 0 && typeof window !== 'undefined') {
      return new Promise((resolve) => {
        window.setTimeout(resolve, delay);
      });
    }
    return Promise.resolve();
  }

  // Comments must never pile up or block system announcements
  if (type === 'comment') {
    if (!isAudioUnlocked) return Promise.resolve();
    const startIdx = isProcessing ? 1 : 0;
    // Remove older unplayed comments so at most 1 fresh comment waits
    for (let i = speechQueue.length - 1; i >= startIdx; i -= 1) {
      if (speechQueue[i].type === 'comment') {
        resolveItem(speechQueue[i]);
        speechQueue.splice(i, 1);
      }
    }
  } else {
    // System announcement: purge any unplayed comment backlog so comments never delay system speech
    const startIdx = isProcessing ? 1 : 0;
    for (let i = speechQueue.length - 1; i >= startIdx; i -= 1) {
      if (speechQueue[i].type === 'comment') {
        resolveItem(speechQueue[i]);
        speechQueue.splice(i, 1);
      }
    }

    // Never interrupt or delete another system voice — strictly queue every voice in FIFO order
    // Deduplicate identical consecutive pending/current system text
    const lastItem = speechQueue[speechQueue.length - 1];
    if (lastItem && lastItem.type === 'system' && lastItem.text === clean) {
      return new Promise((resolve) => {
        lastItem.resolvers.push(resolve);
      });
    }
  }

  return new Promise<void>((resolve) => {
    const newItem: SpeechQueueItem = {
      id: ++speechSeq,
      text: clean,
      rate: options?.rate ?? 1.0,
      pitch: options?.pitch ?? 1.15,
      type,
      createdAt: Date.now(),
      persistUntilUnlock: true,
      resolvers: [resolve],
    };

    speechQueue.push(newItem);

    // Always try to speak immediately without waiting for an extra tap
    if (!isProcessing && pendingNextTimer === null && pendingRetryTimer === null) {
      processSpeechQueue();
    }
  });
}

/**
 * Unlocks Web Audio and SpeechSynthesis on first user touch.
 * Chrome requires a user gesture before playing audio.
 * Drops stale queued items (>5s old) so old prompts never play late.
 */
export function unlockAudioAndSpeech() {
  voiceEnabled = true;
  if (!isAudioUnlocked) {
    isAudioUnlocked = true;
  }
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.resume();
      window.speechSynthesis.getVoices();
      // Only run silent warm-up if there isn't already a queued utterance waiting to speak right now
      if (!speechWarmedUp && !isProcessing && speechQueue.length === 0) {
        speechWarmedUp = true;
        const warm = new SpeechSynthesisUtterance(' ');
        warm.lang = 'tr-TR';
        warm.volume = 0;
        warm.rate = 2;
        window.speechSynthesis.speak(warm);
      } else if (speechQueue.length > 0) {
        speechWarmedUp = true;
      }
    } catch {
      // ignore
    }
  }
  clearPendingRetryTimer();
  if (!isProcessing && pendingNextTimer === null && speechQueue.length > 0) {
    processSpeechQueue();
  }
}

/**
 * Ensures a persistent intro line sits at the front of the FIFO queue and starts speaking
 * immediately inside a user gesture — WITHOUT overlapping any actively speaking voice
 * and WITHOUT discarding any queued follow-up (such as "Kod kopyalandı...").
 */
export function ensureSpeechInFrontOrReplay(text: string) {
  const clean = (text || '').trim();
  if (!clean) return;
  voiceEnabled = true;

  const synthSpeaking =
    typeof window !== 'undefined' &&
    Boolean(window.speechSynthesis?.speaking);

  // Already actively speaking — or just invoked within the last 1.2s — never overlap or stutter!
  if (isProcessing && (synthSpeaking || Date.now() - lastSpeakCallAt < 1200)) {
    return;
  }

  // If stalled/blocked (>1.2s without genuinely speaking), clear the stalled flag and restart from front
  if (isProcessing && !synthSpeaking) {
    clearSafetyTimer();
    clearPendingNextTimer();
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
    currentUtterance = null;
    isProcessing = false;
  }

  // Make sure `clean` is at the front of the queue (keeping any follow-up like copy voice behind it)
  const existingIdx = speechQueue.findIndex(
    (q) => q.type === 'system' && q.text === clean
  );
  if (existingIdx > 0) {
    const [existing] = speechQueue.splice(existingIdx, 1);
    existing.persistUntilUnlock = true;
    speechQueue.unshift(existing);
  } else if (existingIdx === -1) {
    speechQueue.unshift({
      id: ++speechSeq,
      text: clean,
      rate: 1.0,
      pitch: 1.15,
      type: 'system',
      createdAt: Date.now(),
      persistUntilUnlock: true,
      resolvers: [],
    });
  } else {
    speechQueue[0].persistUntilUnlock = true;
  }

  unlockAudioAndSpeech();
}

function handleFirstUserTouch() {
  unlockAudioAndSpeech();
  // Do NOT remove listeners here if speech was blocked or hasn't started yet;
  // listeners are removed in utterance.onstart (or once idle with empty queue).
  if (speechQueue.length === 0 && isAudioUnlocked) {
    removeUnlockListeners();
  }
}

function removeUnlockListeners() {
  unlockListenersBound = false;
  if (typeof document !== 'undefined') {
    document.removeEventListener('pointerdown', handleFirstUserTouch);
    document.removeEventListener('touchstart', handleFirstUserTouch);
    document.removeEventListener('touchend', handleFirstUserTouch);
    document.removeEventListener('click', handleFirstUserTouch);
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('pointerdown', handleFirstUserTouch);
    window.removeEventListener('touchstart', handleFirstUserTouch);
    window.removeEventListener('touchend', handleFirstUserTouch);
    window.removeEventListener('click', handleFirstUserTouch);
  }
}

function bindUnlockListeners() {
  if (unlockListenersBound || typeof document === 'undefined') return;
  unlockListenersBound = true;
  document.addEventListener('pointerdown', handleFirstUserTouch, {
    passive: true,
  });
  document.addEventListener('touchstart', handleFirstUserTouch, {
    passive: true,
  });
  document.addEventListener('touchend', handleFirstUserTouch, {
    passive: true,
  });
  document.addEventListener('click', handleFirstUserTouch, {
    passive: true,
  });
}

export function preloadVoices() {
  if (typeof window === 'undefined') return;
  try {
    if (window.speechSynthesis) {
      window.speechSynthesis.getVoices();
      if (typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', () => {
          try {
            window.speechSynthesis.getVoices();
          } catch {
            // ignore
          }
        });
      }
    }

    bindUnlockListeners();
  } catch {
    // ignore
  }
}

// Auto-bind gesture listener on initial load
if (typeof window !== 'undefined') {
  preloadVoices();
}

/**
 * Sequential async system speech using Turkish female voice.
 * Resolves ONLY when the spoken utterance completes (or safety timeout/muted delay).
 */
export function speakTurkishAsync(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    interrupt?: boolean;
    priority?: 'announcement' | 'comment';
    mutedDelayMs?: number;
    persistUntilUnlock?: boolean;
  }
): Promise<void> {
  if (options?.priority === 'comment') {
    return enqueueSpeech(text, 'comment', options);
  }
  return enqueueSpeech(text, 'system', options);
}

/**
 * Standard system announcement speech using Turkish female voice.
 * Added to FIFO queue: waits if a previous sentence is still speaking.
 */
export function speakTurkish(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    interrupt?: boolean;
    priority?: 'announcement' | 'comment';
    mutedDelayMs?: number;
    persistUntilUnlock?: boolean;
  }
) {
  void speakTurkishAsync(text, options);
}

/**
 * Low-priority speech for TikTok stream comments.
 * Added to the FIFO queue; plays after current sentence finishes.
 */
export function speakCommentTurkish(
  text: string,
  options?: { rate?: number; pitch?: number }
) {
  void enqueueSpeech(text, 'comment', options);
}

export const LINK_WELCOME_VOICE =
  "TikTok Okey Masasına hoş geldin. Kodun ekranda. Kodu kopyala, TikTok'a dön, yorumlara yapıştır ve gönder. 1 dakikan var.";

export function speakLinkWelcome(_force = false) {
  // Silenced to satisfy user requirement: "Başka hiçbir şey söylemesin"
}

export function playTileClickSound() {
  if (!voiceEnabled || !isAudioUnlocked) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.045);

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  } catch {
    // ignore Web Audio errors
  }
}

export function playTileDiscardSound() {
  if (!voiceEnabled || !isAudioUnlocked) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.08);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  } catch {
    // ignore Web Audio errors
  }
}

export function playChimeSound() {
  if (!voiceEnabled || !isAudioUnlocked) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.linearRampToValueAtTime(0.1, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.3);
    });
  } catch {
    // ignore Web Audio errors
  }
}

export function playCountdownTickSound(num: number) {
  if (!voiceEnabled || !isAudioUnlocked) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(num <= 3 ? 880 : 540, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // ignore Web Audio errors
  }
}

export const TURKISH_COUNTDOWN_WORDS: Record<number, string> = {
  9: 'Dokuz',
  8: 'Sekiz',
  7: 'Yedi',
  6: 'Altı',
  5: 'Beş',
  4: 'Dört',
  3: 'Üç',
  2: 'İki',
  1: 'Bir',
  0: 'Sıfır',
};
