import { useEffect, useRef, useState } from 'react';
import {
  Check,
  KeyRound,
  Lock,
  User,
  X,
} from 'lucide-react';
import {
  ensureSpeechInFrontOrReplay,
  isAudioReady,
  playChimeSound,
  playTileClickSound,
  setVoiceEnabled,
  subscribeSpeechStart,
  unlockAudioAndSpeech,
  waitForSpeechIdle,
} from '../utils/audio';
import { PLAYER_FLOW_COPY, speakFlowLine } from '../utils/playerFlow';

type LinkStep = 'code' | 'checking' | 'verified';

interface VerifiedPlayerPayload {
  name: string;
  avatarUrl?: string;
}

interface LinkScreenProps {
  onEnterWaiting: (player?: VerifiedPlayerPayload) => void;
  onAdminUnlock: () => void;
  onCodeIssued?: (code: string) => void;
  activeCode?: string;
  isCodeSeenInComments?: boolean;
  codeDurationSeconds?: number;
}

export function LinkScreen({
  onEnterWaiting,
  onAdminUnlock,
  onCodeIssued,
  activeCode = '8472',
  isCodeSeenInComments = false,
  codeDurationSeconds = 60,
}: LinkScreenProps) {
  const [step, setStep] = useState<LinkStep>('code');
  const [currentCode, setCurrentCode] = useState<string>(activeCode);
  const [copied, setCopied] = useState(false);
  const [codeSecondsLeft, setCodeSecondsLeft] = useState(60);
  const [canTapProfile, setCanTapProfile] = useState(false);
  const [verifiedPlayer, setVerifiedPlayer] = useState<VerifiedPlayerPayload>({
    name: 'Sen',
    avatarUrl: '',
  });

  const [introVoiceStarted, setIntroVoiceStarted] = useState(() =>
    isAudioReady()
  );

  // Admin "Giriş" (Password: 1996) Modal State
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);

  const introSpokenRef = useRef(false);
  const introVoiceStartedRef = useRef(isAudioReady());
  const copyTimerRef = useRef<number | null>(null);
  const stepRef = useRef<LinkStep>(step);
  const checkingSpokenRef = useRef(false);
  const checkingSpeechPromiseRef = useRef<Promise<void> | null>(null);
  const transitioningToVerifiedRef = useRef(false);
  const canTapProfileRef = useRef(false);
  const unmountedRef = useRef(false);
  const onCodeIssuedRef = useRef(onCodeIssued);
  const sessionIdRef = useRef<string>('');

  const getPlayerSessionId = () => {
    if (sessionIdRef.current) return sessionIdRef.current;
    try {
      const stored = window.localStorage.getItem('okey_player_session_id');
      if (stored) {
        sessionIdRef.current = stored;
        return stored;
      }
      const created = `p-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
      window.localStorage.setItem('okey_player_session_id', created);
      sessionIdRef.current = created;
      return created;
    } catch {
      const fallback = `p-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
      sessionIdRef.current = fallback;
      return fallback;
    }
  };

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  useEffect(() => {
    onCodeIssuedRef.current = onCodeIssued;
  }, [onCodeIssued]);

  const issueFreshCode = (forceNew = false) => {
    const sessionId = getPlayerSessionId();
    fetch('/api/code/issue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, forceNew }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            code?: string;
            sessionId?: string;
            ttlSeconds?: number;
            status?: string;
            author?: string | null;
            avatarUrl?: string | null;
          } | null
        ) => {
          if (data?.sessionId) {
            sessionIdRef.current = data.sessionId;
            try {
              window.localStorage.setItem(
                'okey_player_session_id',
                data.sessionId
              );
            } catch {
              // ignore storage errors
            }
          }
          const nextCode =
            data?.code || String(Math.floor(1000 + Math.random() * 9000));
          setCurrentCode(nextCode);
          setCodeSecondsLeft(data?.ttlSeconds ?? codeDurationSeconds);
          onCodeIssuedRef.current?.(nextCode);

          // If the server already caught this player's code in comments while away,
          // jump straight into "Kod kontrol ediliyor" (polling will then show profile picture after speech).
          if (data?.status === 'checking' || data?.status === 'verified') {
            if (data.author) {
              setVerifiedPlayer({
                name: data.author,
                avatarUrl: data.avatarUrl || '',
              });
            }
            enterCheckingState();
          } else {
            checkingSpokenRef.current = false;
            checkingSpeechPromiseRef.current = null;
            transitioningToVerifiedRef.current = false;
          }
        }
      )
      .catch(() => {
        const fallbackCode = String(Math.floor(1000 + Math.random() * 9000));
        checkingSpokenRef.current = false;
        checkingSpeechPromiseRef.current = null;
        transitioningToVerifiedRef.current = false;
        setCurrentCode(fallbackCode);
        setCodeSecondsLeft(codeDurationSeconds);
        onCodeIssuedRef.current?.(fallbackCode);
      });
  };

  useEffect(() => {
    unmountedRef.current = false;
    issueFreshCode();
    return () => {
      unmountedRef.current = true;
      transitioningToVerifiedRef.current = false;
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Queue the exact intro voice once on open inside the single FIFO queue.
  // Any movement (touch, swipe, slight scroll, pointer move, click, wheel, key) starts it immediately,
  // and once utterance.onstart confirms it actually started, all listeners detach so it plays ONLY ONCE.
  useEffect(() => {
    setVoiceEnabled(true);

    const DOC_EVENTS = [
      'pointerdown',
      'pointermove',
      'touchstart',
      'touchmove',
      'touchend',
      'click',
      'keydown',
    ] as const;

    const WIN_EVENTS = ['scroll', 'wheel'] as const;

    const cleanup = () => {
      DOC_EVENTS.forEach((evt) => {
        document.removeEventListener(evt, handleAnyMovement, true);
      });
      WIN_EVENTS.forEach((evt) => {
        window.removeEventListener(evt, handleAnyMovement, true);
      });
    };

    const unsubscribeStart = subscribeSpeechStart((text) => {
      if (text === PLAYER_FLOW_COPY.linkIntro) {
        introVoiceStartedRef.current = true;
        cleanup();
        if (!unmountedRef.current) {
          setIntroVoiceStarted(true);
        }
      }
    });

    if (!introSpokenRef.current) {
      introSpokenRef.current = true;
      void speakFlowLine(PLAYER_FLOW_COPY.linkIntro, {
        persistUntilUnlock: true,
      });
    }

    function handleAnyMovement() {
      if (introVoiceStartedRef.current || stepRef.current !== 'code') {
        cleanup();
        return;
      }
      setVoiceEnabled(true);
      ensureSpeechInFrontOrReplay(PLAYER_FLOW_COPY.linkIntro);
    }

    if (!introVoiceStartedRef.current) {
      DOC_EVENTS.forEach((evt) => {
        document.addEventListener(evt, handleAnyMovement, {
          capture: true,
          passive: true,
        });
      });
      WIN_EVENTS.forEach((evt) => {
        window.addEventListener(evt, handleAnyMovement, {
          capture: true,
          passive: true,
        });
      });
    }

    return () => {
      cleanup();
      unsubscribeStart();
    };
  }, []);

  // 1-minute countdown under the code; when expired, ask server for a brand-new code (only if not matched)
  useEffect(() => {
    if (step !== 'code') return;
    if (codeSecondsLeft <= 0) {
      issueFreshCode(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setCodeSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [step, codeSecondsLeft]);

  const enterCheckingState = () => {
    canTapProfileRef.current = false;
    setCanTapProfile(false);
    stepRef.current = 'checking';
    setStep('checking');
    if (!checkingSpokenRef.current) {
      checkingSpokenRef.current = true;
      playTileClickSound();
      checkingSpeechPromiseRef.current = speakFlowLine(
        PLAYER_FLOW_COPY.checkingCode,
        { mutedDelayMs: 900 }
      );
    }
  };

  // Poll server so real TikTok live comments posted to /api/tiktok/comment trigger checking & verification
  useEffect(() => {
    if (!currentCode) return;

    let cancelled = false;
    const checkStatus = async () => {
      if (stepRef.current === 'verified') return;
      try {
        const sessionId = getPlayerSessionId();
        const res = await fetch(
          `/api/code/status?code=${encodeURIComponent(
            currentCode
          )}&sessionId=${encodeURIComponent(sessionId)}`
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          valid?: boolean;
          status?: string;
          author?: string | null;
          avatarUrl?: string | null;
        };
        if (cancelled) return;

        if (data.status === 'checking') {
          enterCheckingState();
        } else if (data.valid && data.status === 'verified') {
          const nextPlayer: VerifiedPlayerPayload = {
            name: data.author || 'Sen',
            avatarUrl: data.avatarUrl || '',
          };
          setVerifiedPlayer(nextPlayer);

          if (!transitioningToVerifiedRef.current) {
            transitioningToVerifiedRef.current = true;
            if (stepRef.current === 'code') {
              enterCheckingState();
            }
            // Strictly wait until "Kod kontrol ediliyor" finishes speaking BEFORE showing profile picture
            await (checkingSpeechPromiseRef.current ?? Promise.resolve());
            await waitForSpeechIdle();
            if (
              cancelled ||
              unmountedRef.current ||
              !transitioningToVerifiedRef.current ||
              stepRef.current !== 'checking'
            ) {
              transitioningToVerifiedRef.current = false;
              return;
            }
            transitioningToVerifiedRef.current = false;
            canTapProfileRef.current = false;
            setCanTapProfile(false);
            playChimeSound();
            stepRef.current = 'verified';
            setStep('verified');
          }
        } else if (data.status === 'expired') {
          transitioningToVerifiedRef.current = false;
          checkingSpokenRef.current = false;
          checkingSpeechPromiseRef.current = null;
          canTapProfileRef.current = false;
          setCanTapProfile(false);
          stepRef.current = 'code';
          setStep('code');
          issueFreshCode();
        }
      } catch {
        // Ignore transient network errors while polling
      }
    };

    // Check immediately on entry, on returning to the tab, and silently every 2 seconds
    checkStatus();
    const interval = window.setInterval(checkStatus, 2000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkStatus();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [currentCode]);

  // Speak exact prompt when verified profile picture appears; unlock tap ONLY after speech finishes
  useEffect(() => {
    if (step !== 'verified') {
      canTapProfileRef.current = false;
      setCanTapProfile(false);
      return;
    }

    let cancelled = false;
    canTapProfileRef.current = false;
    setCanTapProfile(false);

    (async () => {
      await speakFlowLine(PLAYER_FLOW_COPY.verifiedTapPrompt, {
        mutedDelayMs: 900,
      });
      if (!cancelled && stepRef.current === 'verified') {
        canTapProfileRef.current = true;
        setCanTapProfile(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [step]);

  // If an in-app comment matched the current code, trigger checking
  useEffect(() => {
    if (isCodeSeenInComments && step === 'code') {
      enterCheckingState();
    }
  }, [isCodeSeenInComments, step]);

  // Copy code on tap (directly on the code) and show "Kopyalandı" underneath.
  // NEVER interrupt the opening "Hoş geldin..." voice — if it hasn't started yet, start it first,
  // then strictly queue "Kod kopyalandı..." behind it.
  const handleCopyCode = () => {
    setVoiceEnabled(true);
    if (!introVoiceStartedRef.current) {
      ensureSpeechInFrontOrReplay(PLAYER_FLOW_COPY.linkIntro);
    } else {
      unlockAudioAndSpeech();
    }

    const copyFallback = () => {
      try {
        const el = document.createElement('textarea');
        el.value = currentCode;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        // ignore clipboard fallback error
      }
    };

    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(currentCode).catch(copyFallback);
    } else {
      copyFallback();
    }

    playTileClickSound();
    void speakFlowLine(PLAYER_FLOW_COPY.codeCopiedVoice, {
      persistUntilUnlock: true,
    });
    setCopied(true);
    if (copyTimerRef.current) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2500);
  };

  const handleProfileTap = () => {
    if (step !== 'verified' || !canTapProfileRef.current) {
      return;
    }
    unlockAudioAndSpeech();
    playChimeSound();
    fetch('/api/tiktok/enter-waiting', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: currentCode,
        sessionId: getPlayerSessionId(),
        name: verifiedPlayer.name,
        avatarUrl: verifiedPlayer.avatarUrl || '',
      }),
    }).catch(() => {});
    onEnterWaiting(verifiedPlayer);
  };

  const handleAdminSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudioAndSpeech();
    if (adminPassword.trim() === '1996') {
      playChimeSound();
      setAdminError(null);
      setAdminModalOpen(false);
      setAdminPassword('');
      onAdminUnlock();
    } else {
      playTileClickSound();
      setAdminError('Hatalı şifre! Giriş yetkiniz yok.');
    }
  };

  return (
    <section
      aria-label="Link Ekranı"
      className="flex-1 flex flex-col items-center justify-center px-4 py-4 select-none animate-soft-pop"
    >
      <div className="relative w-full max-w-[340px] rounded-3xl bg-black/60 backdrop-blur-md border-2 border-amber-400/60 px-5 py-6 text-center shadow-[0_18px_42px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,240,185,0.22)]">
        {/* Top Header Row: Admin "Giriş" on top-left */}
        <div className="w-full flex items-center justify-start mb-2">
          {/* Subtle Admin Giriş button (only for the creator with 1996 password) */}
          <button
            type="button"
            data-admin-btn="true"
            onClick={() => {
              unlockAudioAndSpeech();
              setAdminError(null);
              setAdminModalOpen(true);
            }}
            aria-label="Giriş"
            className="flex items-center gap-1 rounded-full bg-black/75 hover:bg-amber-400/20 active:scale-95 border border-amber-300/40 px-2.5 py-1 text-[11px] font-bold text-amber-200/90 shadow-sm cursor-pointer transition-all"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Giriş</span>
          </button>
        </div>

        {/* STEP 1: CODE DISPLAY & COPY */}
        {step === 'code' && (
          <div className="flex flex-col items-center animate-soft-pop">
            <div className="mx-auto w-[68px] h-[68px] rounded-full bg-gradient-to-b from-zinc-500 to-zinc-700 border-2 border-zinc-400/80 flex items-center justify-center shadow-lg mb-2">
              <User className="w-8 h-8 text-white" strokeWidth={2} />
            </div>

            <div className="font-display text-[15px] font-extrabold text-white mb-1">
              Konuk Oyuncu
            </div>

            <div className="mt-1 text-[11.5px] font-semibold text-amber-100/80">
              Canlı Yayın Kodun
            </div>

            {/* Prominent Clickable Gold Code (tap directly on code to copy) */}
            <button
              type="button"
              data-copy-code="true"
              onClick={handleCopyCode}
              aria-label={`Kodu kopyala: ${currentCode}`}
              className="group relative my-1 px-4 py-1 rounded-2xl border-2 border-amber-300/55 bg-black/45 hover:bg-amber-400/15 active:scale-95 shadow-[0_0_24px_rgba(250,204,21,0.28)] cursor-pointer transition-all focus:outline-none"
            >
              <span className="gold-title-glow font-display text-[48px] font-extrabold tracking-[0.14em] leading-tight tabular-nums select-all block">
                {currentCode}
              </span>
            </button>

            {/* "Kopyalandı" label directly underneath the code when copied */}
            {copied ? (
              <div
                aria-live="polite"
                className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/25 border border-emerald-300/80 px-3 py-0.5 text-[13px] font-extrabold text-emerald-200 shadow-sm animate-soft-pop"
              >
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />
                <span>{PLAYER_FLOW_COPY.codeCopiedLabel}</span>
              </div>
            ) : (
              <span className="mt-1 text-[11px] font-semibold text-amber-200/75">
                Kodun üstüne basarak kopyala
              </span>
            )}

            {/* Exact instruction text — shown LARGE when voice hasn't started yet */}
            <div
              className={`mt-3 w-full rounded-2xl px-3 py-2.5 border leading-snug transition-all ${
                !introVoiceStarted
                  ? 'bg-amber-400/15 border-amber-300/85 shadow-[0_0_20px_rgba(250,204,21,0.25)]'
                  : 'bg-black/35 border-amber-300/35'
              }`}
            >
              <p
                className={
                  !introVoiceStarted
                    ? 'text-[16.5px] sm:text-[17.5px] font-extrabold text-yellow-100'
                    : 'text-[12.5px] font-bold text-amber-200'
                }
              >
                {PLAYER_FLOW_COPY.linkIntro}
              </p>
            </div>

            {/* 1-Minute Countdown */}
            {codeSecondsLeft > 0 ? (
              <div
                className={`mt-2 font-display text-[16px] font-extrabold tabular-nums ${
                  codeSecondsLeft <= 10
                    ? 'text-rose-400 animate-pulse drop-shadow-[0_0_10px_rgba(244,63,94,0.9)]'
                    : 'gold-title-glow'
                }`}
              >
                Kalan süre: {codeSecondsLeft} saniye
              </div>
            ) : (
              <div className="mt-2 rounded-xl bg-rose-950/80 border border-rose-400/80 px-2.5 py-1 text-[12px] font-bold text-rose-200 leading-snug">
                Süre doldu, lütfen yeni kod alınız
              </div>
            )}
          </div>
        )}

        {/* STEP 2: CHECKING CODE */}
        {step === 'checking' && (
          <div className="py-12 flex flex-col items-center justify-center animate-soft-pop">
            <div
              className="w-[72px] h-[72px] rounded-full border-[5px] border-amber-300/20 border-t-yellow-300 animate-spin shadow-[0_0_24px_rgba(250,204,21,0.4)]"
              aria-label="Kontrol ediliyor"
            />
            <p className="mt-6 gold-title-glow font-display text-[22px] font-extrabold tracking-wide">
              {PLAYER_FLOW_COPY.checkingCode}
            </p>
            <p className="mt-1 text-[12px] font-semibold text-amber-200/70">
              {PLAYER_FLOW_COPY.checkingSubtext}
            </p>
          </div>
        )}

        {/* STEP 3: VERIFIED PROFILE PICTURE */}
        {step === 'verified' && (
          <div className="py-6 flex flex-col items-center justify-center animate-soft-pop">
            <button
              type="button"
              onClick={handleProfileTap}
              disabled={!canTapProfile}
              data-ready={canTapProfile ? 'true' : 'false'}
              aria-label={PLAYER_FLOW_COPY.verifiedTapPrompt}
              className={`group flex flex-col items-center focus:outline-none ${
                canTapProfile ? 'cursor-pointer' : 'cursor-wait opacity-90'
              }`}
            >
              {/* Big glowing orange/gold profile picture */}
              <div className="relative w-[116px] h-[116px] rounded-full overflow-hidden bg-gradient-to-br from-orange-300 via-orange-500 to-orange-700 border-4 border-amber-200 shadow-[0_0_36px_rgba(249,115,22,0.85),0_8px_24px_rgba(0,0,0,0.7)] flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
                <span className="font-display text-[58px] font-extrabold text-white leading-none drop-shadow">
                  {(verifiedPlayer.name || 'S').charAt(0).toUpperCase()}
                </span>
                {verifiedPlayer.avatarUrl && (
                  <img
                    src={verifiedPlayer.avatarUrl}
                    alt={verifiedPlayer.name}
                    className="absolute inset-0 w-full h-full object-cover object-center block"
                  />
                )}
              </div>
              <span className="mt-3.5 font-display text-[22px] font-extrabold text-white tracking-wide">
                {verifiedPlayer.name || 'Sen'}
              </span>
              <span className="mt-2 text-[13px] font-extrabold text-amber-200 bg-amber-400/20 border border-amber-300/60 rounded-full px-4 py-1.5 shadow-sm">
                {PLAYER_FLOW_COPY.verifiedTapPrompt}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* ADMIN 1996 PASSWORD MODAL */}
      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-soft-pop"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-[320px] rounded-2xl bg-gradient-to-b from-[#3a0c16] via-[#24060d] to-[#140206] border-2 border-amber-400 p-5 text-center shadow-[0_0_36px_rgba(250,204,21,0.45)]">
            <button
              type="button"
              onClick={() => {
                setAdminModalOpen(false);
                setAdminPassword('');
                setAdminError(null);
              }}
              aria-label="Kapat"
              className="absolute top-3 right-3 text-amber-200/70 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mx-auto w-10 h-10 rounded-full bg-amber-400/20 border border-amber-300/60 flex items-center justify-center mb-3">
              <Lock className="w-5 h-5 text-amber-300" />
            </div>

            <h3 className="gold-title-glow font-display text-[20px] font-extrabold">
              Yönetici Girişi
            </h3>
            <p className="mt-1 text-[12px] font-semibold text-amber-100/75">
              Sadece yöneticiye aittir. Şifreyi giriniz:
            </p>

            <form onSubmit={handleAdminSubmit} className="mt-4 space-y-3">
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={adminPassword}
                onChange={(e) => {
                  setAdminPassword(e.target.value);
                  setAdminError(null);
                }}
                placeholder="Şifre (4 hane)"
                aria-label="Yönetici Şifresi"
                className="w-full h-[44px] rounded-xl bg-black/80 border border-amber-300/80 px-3 text-center font-display text-[20px] font-extrabold text-yellow-300 focus:outline-none focus:border-yellow-200 tracking-[0.3em]"
              />

              {adminError && (
                <p className="text-[12px] font-bold text-rose-300 leading-tight">
                  {adminError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 hover:brightness-110 active:scale-[0.98] text-[#221102] font-display text-[14px] font-extrabold cursor-pointer shadow-md transition-all"
              >
                Giriş Yap
              </button>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
