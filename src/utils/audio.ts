let audioCtx: AudioContext | null = null;
let voiceEnabled = true;

export function setVoiceEnabled(enabled: boolean) {
  voiceEnabled = enabled;
  if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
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
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {
        // autoplay blocked until gesture
      });
    }
    return audioCtx;
  } catch {
    return null;
  }
}

// Prefer the phone/browser's own Turkish female voice (never calls any external API)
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
    ];

    const maleHints = ['tolga', 'cem', 'ahmet', 'mehmet', 'male', 'erkek', 'man'];

    const explicitFemale = trVoices.find((v) =>
      femaleHints.some((hint) => v.name.toLowerCase().includes(hint))
    );
    if (explicitFemale) return explicitFemale;

    const nonMale = trVoices.find(
      (v) => !maleHints.some((hint) => v.name.toLowerCase().includes(hint))
    );
    return nonMale || trVoices[0] || null;
  } catch {
    return null;
  }
}

export const LINK_WELCOME_VOICE =
  "TikTok Okey Masasına hoş geldin. Kodun ekranda. Kodu kopyala, TikTok'a dön, yorumlara yapıştır ve gönder. 1 dakikan var.";

let lastLinkWelcomeAt = 0;
let firstTouchBound = false;

interface CommentSpeechItem {
  id: number;
  text: string;
  rate: number;
  pitch: number;
}

let speechIdSeq = 0;
let isSpeakingAnnouncement = false;
let isSpeakingComment = false;
let currentUtterance: SpeechSynthesisUtterance | null = null;
let queuedComments: CommentSpeechItem[] = [];
let speechSafetyTimer: number | null = null;
let commentDelayTimer: number | null = null;

function clearSafetyTimer() {
  if (speechSafetyTimer !== null) {
    window.clearTimeout(speechSafetyTimer);
    speechSafetyTimer = null;
  }
}

function clearCommentDelayTimer() {
  if (commentDelayTimer !== null) {
    window.clearTimeout(commentDelayTimer);
    commentDelayTimer = null;
  }
}

function playNextQueuedComment() {
  if (!voiceEnabled || isSpeakingAnnouncement) return;
  if (queuedComments.length === 0) return;

  const next = queuedComments.shift();
  if (!next) return;

  speakDirect(next.text, next.rate, next.pitch, false);
}

function speakDirect(
  text: string,
  rate: number,
  pitch: number,
  isAnnouncement: boolean
) {
  if (
    !voiceEnabled ||
    typeof window === 'undefined' ||
    !window.speechSynthesis ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }

  try {
    const synth = window.speechSynthesis;
    synth.resume();

    if (isAnnouncement) {
      isSpeakingAnnouncement = true;
      isSpeakingComment = false;
    } else {
      isSpeakingComment = true;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    currentUtterance = utterance;
    utterance.lang = 'tr-TR';
    utterance.volume = 1;
    utterance.rate = rate;
    utterance.pitch = pitch;

    const voice = pickTurkishFemaleVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang || 'tr-TR';
    }

    const handleDone = () => {
      clearSafetyTimer();
      if (currentUtterance === utterance) {
        currentUtterance = null;
      }
      if (isAnnouncement) {
        isSpeakingAnnouncement = false;
        // Announcement finished! Wait a small natural pause (280ms) and play queued comments
        clearCommentDelayTimer();
        commentDelayTimer = window.setTimeout(() => {
          commentDelayTimer = null;
          if (!isSpeakingAnnouncement) {
            playNextQueuedComment();
          }
        }, 280);
      } else {
        isSpeakingComment = false;
        // Comment finished! Wait a small pause (220ms) and play next queued comment if any
        clearCommentDelayTimer();
        commentDelayTimer = window.setTimeout(() => {
          commentDelayTimer = null;
          if (!isSpeakingAnnouncement) {
            playNextQueuedComment();
          }
        }, 220);
      }
    };

    utterance.onend = handleDone;
    utterance.onerror = handleDone;

    // Safety timeout in case browser synthesis fails to fire onend
    clearSafetyTimer();
    const safetyMs = Math.max(2500, Math.min(10000, (text.length / 8) * 1000 + 1500));
    speechSafetyTimer = window.setTimeout(() => {
      handleDone();
    }, safetyMs);

    synth.speak(utterance);
  } catch {
    if (isAnnouncement) {
      isSpeakingAnnouncement = false;
    } else {
      isSpeakingComment = false;
    }
  }
}

export function unlockAudioAndSpeech() {
  voiceEnabled = true;
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try {
      window.speechSynthesis.resume();
      window.speechSynthesis.getVoices();
    } catch {
      // ignore
    }
  }
}

/**
 * High-priority Turkish speech for game announcements (turn changes, win, okey, timers, etc.).
 * Announcements immediately take precedence over comments, and any queued comments play after
 * the announcement finishes speaking.
 */
export function speakTurkish(
  text: string,
  options?: {
    rate?: number;
    pitch?: number;
    interrupt?: boolean;
    priority?: 'announcement' | 'comment';
  }
) {
  if (options?.priority === 'comment') {
    speakCommentTurkish(text, options);
    return;
  }

  if (
    !voiceEnabled ||
    typeof window === 'undefined' ||
    !window.speechSynthesis ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }

  clearCommentDelayTimer();

  const synth = window.speechSynthesis;
  synth.resume();

  // If a comment is currently speaking, stop it immediately so the announcement speaks first!
  if (isSpeakingComment && currentUtterance) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    isSpeakingComment = false;
    currentUtterance = null;
  } else if (options?.interrupt !== false && isSpeakingAnnouncement) {
    try {
      synth.cancel();
    } catch {
      // ignore
    }
    isSpeakingAnnouncement = false;
    currentUtterance = null;
  }

  const rate = options?.rate ?? 1.0;
  const pitch = options?.pitch ?? 1.18;
  speakDirect(text, rate, pitch, true);
}

/**
 * Low-priority speech for live TikTok viewer comments.
 * If an announcement is speaking, the comment waits in queue and is spoken after the announcement ends.
 * Never talks over an announcement or another comment.
 */
export function speakCommentTurkish(
  text: string,
  options?: { rate?: number; pitch?: number }
) {
  if (
    !voiceEnabled ||
    typeof window === 'undefined' ||
    !window.speechSynthesis ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }

  const item: CommentSpeechItem = {
    id: ++speechIdSeq,
    text,
    rate: options?.rate ?? 1.0,
    pitch: options?.pitch ?? 1.18,
  };

  // If an announcement is currently speaking, queue the comment to play after the announcement finishes
  if (isSpeakingAnnouncement) {
    if (queuedComments.length >= 2) {
      queuedComments.shift();
    }
    queuedComments.push(item);
    return;
  }

  // If another comment is currently speaking, queue this comment
  if (isSpeakingComment || window.speechSynthesis.speaking) {
    if (queuedComments.length >= 2) {
      queuedComments.shift();
    }
    queuedComments.push(item);
    return;
  }

  speakDirect(item.text, item.rate, item.pitch, false);
}

export function speakLinkWelcome(force = false) {
  const now = Date.now();
  if (!force && now - lastLinkWelcomeAt < 1200) {
    return;
  }
  lastLinkWelcomeAt = now;
  unlockAudioAndSpeech();
  speakTurkish(LINK_WELCOME_VOICE, {
    rate: 1.0,
    pitch: 1.18,
    interrupt: true,
  });
}

export function preloadVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try {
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
    if (!firstTouchBound && typeof document !== 'undefined') {
      firstTouchBound = true;
      const unlockOnce = () => {
        unlockAudioAndSpeech();
        document.removeEventListener('pointerdown', unlockOnce);
        document.removeEventListener('touchstart', unlockOnce);
      };
      document.addEventListener('pointerdown', unlockOnce, { passive: true });
      document.addEventListener('touchstart', unlockOnce, { passive: true });
    }
  } catch {
    // ignore
  }
}

export function playTileClickSound() {
  if (!voiceEnabled) return;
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
  if (!voiceEnabled) return;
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
  if (!voiceEnabled) return;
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
  if (!voiceEnabled) return;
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
