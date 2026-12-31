import { useEffect, useRef, useState } from 'react';
import { Check, Copy, User, Volume2 } from 'lucide-react';
import {
  playChimeSound,
  playTileClickSound,
  setVoiceEnabled,
  speakLinkWelcome,
  speakTurkish,
  unlockAudioAndSpeech,
} from '../utils/audio';

type LinkStep = 'idle' | 'checking' | 'verified';

interface LinkScreenProps {
  isCodeSeenInComments: boolean;
  onRecordCodeComment: (code: string) => void;
  onEnterWaiting: () => void;
}

export function LinkScreen({
  isCodeSeenInComments,
  onRecordCodeComment,
  onEnterWaiting,
}: LinkScreenProps) {
  const [step, setStep] = useState<LinkStep>('idle');
  const [copied, setCopied] = useState(false);
  const [codeSecondsLeft, setCodeSecondsLeft] = useState(59);
  const expiredSpokenRef = useRef(false);
  const introSpokenRef = useRef(false);
  const verifiedSpokenRef = useRef(false);

  // Speak instructions immediately when entering Link screen (deduplicated if TopTabs click just fired it)
  useEffect(() => {
    if (introSpokenRef.current) return;
    introSpokenRef.current = true;
    speakLinkWelcome(false);
  }, []);

  // Continuous 59-second countdown under 8472; stops as soon as user sends the code
  useEffect(() => {
    if (step !== 'idle' || codeSecondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setCodeSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [step, codeSecondsLeft]);

  // Repeat reminder as countdown runs low (25s, 15s, 7s) and announce expiry at 0s
  useEffect(() => {
    if (step !== 'idle') return;
    if (
      codeSecondsLeft === 25 ||
      codeSecondsLeft === 15 ||
      codeSecondsLeft === 7
    ) {
      speakTurkish('Acele et, kodunu yorumlara yaz.', {
        rate: 1.02,
        pitch: 1.18,
        interrupt: true,
      });
    } else if (codeSecondsLeft === 0 && !expiredSpokenRef.current) {
      expiredSpokenRef.current = true;
      speakTurkish(
        'Süren doldu, yerine beşinci en çok beğeni yapan kişi gelecek.',
        { rate: 1.0, pitch: 1.18, interrupt: true }
      );
    }
  }, [step, codeSecondsLeft]);

  // If 8472 is seen in live comments while waiting on Link screen, reveal Sen profile picture
  useEffect(() => {
    if (!isCodeSeenInComments || step === 'verified') return;
    setStep('verified');
    if (!verifiedSpokenRef.current) {
      verifiedSpokenRef.current = true;
      playChimeSound();
      speakTurkish(
        'Kodun bulundu, hoş geldin, masaya oturmak için resmine bas.'
      );
    }
  }, [isCodeSeenInComments, step]);

  useEffect(() => {
    if (step !== 'checking') return;
    const timer = window.setTimeout(() => {
      onRecordCodeComment('8472');
      setStep('verified');
      if (!verifiedSpokenRef.current) {
        verifiedSpokenRef.current = true;
        playChimeSound();
        speakTurkish(
          'Kodun bulundu, hoş geldin, masaya oturmak için resmine bas.'
        );
      }
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [step, onRecordCodeComment]);

  const handleOpenVoice = () => {
    setVoiceEnabled(true);
    playTileClickSound();
    speakLinkWelcome(true);
  };

  const handleCopyCode = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText('8472').catch(() => {});
    }
    playTileClickSound();
    speakTurkish('Kodun kopyalandı.');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleTestSent = () => {
    playTileClickSound();
    speakTurkish('Kodun kontrol ediliyor.');
    setStep('checking');
  };

  const handleProfileTap = () => {
    unlockAudioAndSpeech();
    if (!isCodeSeenInComments) {
      playTileClickSound();
      speakTurkish('Önce kodunu yorumlara at.', {
        rate: 1.0,
        pitch: 1.18,
        interrupt: true,
      });
      return;
    }
    playChimeSound();
    speakTurkish('Bekleme odasına geçiliyor.', {
      rate: 1.0,
      pitch: 1.18,
      interrupt: true,
    });
    onEnterWaiting();
  };

  return (
    <section
      aria-label="Link Ekranı"
      className="flex-1 flex flex-col items-center justify-center px-5 py-6 animate-soft-pop"
    >
      <div className="relative w-full max-w-[330px] rounded-3xl bg-black/58 backdrop-blur-md border-2 border-amber-400/60 px-6 py-7 text-center shadow-[0_18px_42px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,240,185,0.22)]">
        {/* Small "Ses Aç" button in top-right corner of card */}
        <button
          type="button"
          onClick={handleOpenVoice}
          aria-label="Ses Aç"
          className="absolute top-3.5 right-3.5 flex items-center gap-1 rounded-full bg-amber-400/18 hover:bg-amber-400/30 active:scale-95 border border-amber-300/70 px-2.5 py-1 text-[11px] font-extrabold text-amber-200 shadow-sm cursor-pointer transition-all"
        >
          <Volume2 className="w-3.5 h-3.5 shrink-0" />
          <span>Ses Aç</span>
        </button>

        {step === 'idle' && (
          <>
            {/* Gray round user icon (blocks waiting room entry until code appears in comments) */}
            <button
              type="button"
              onClick={handleProfileTap}
              aria-label="Profil resmi"
              className="mx-auto w-[84px] h-[84px] rounded-full bg-gradient-to-b from-zinc-400 to-zinc-600 border-2 border-zinc-300/70 flex items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95 focus:outline-none"
            >
              <User className="w-11 h-11 text-zinc-100" strokeWidth={2} />
            </button>

            <div className="mt-3 font-display text-[19px] font-extrabold text-white">
              Konuk
            </div>

            <div className="mt-3 text-[13px] font-semibold text-amber-100/80">
              Kodun
            </div>

            <div className="gold-title-glow mt-1 font-display text-[48px] font-extrabold tracking-[0.14em] leading-none tabular-nums">
              8472
            </div>

            {/* Countdown directly under 8472: large gold, flashing red in last 10s */}
            {codeSecondsLeft > 0 ? (
              <div
                className={`mt-3 font-display text-[20px] font-extrabold leading-tight tabular-nums ${
                  codeSecondsLeft <= 10
                    ? 'text-rose-400 animate-pulse drop-shadow-[0_0_12px_rgba(244,63,94,0.95)]'
                    : 'gold-title-glow'
                }`}
              >
                Kalan süre {codeSecondsLeft} saniye
              </div>
            ) : (
              <div className="mt-2 rounded-xl bg-rose-950/80 border border-rose-400/80 px-3 py-2 font-display text-[13.5px] font-extrabold text-rose-200 leading-snug animate-soft-pop">
                Süren doldu, yerine 5. en çok beğeni yapan kişi gelecek
              </div>
            )}

            {/* Yellow "Kodu Kopyala" button -> turns into "Kopyalandı" */}
            <button
              type="button"
              onClick={handleCopyCode}
              className="mt-5 w-full min-h-[48px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 hover:brightness-110 active:scale-[0.98] text-[#221102] font-display text-[15px] font-extrabold flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(250,204,21,0.42),0_3px_0_#925e04] cursor-pointer transition-all"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 shrink-0" strokeWidth={3} />
                  <span>Kopyalandı</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" />
                  <span>Kodu Kopyala</span>
                </>
              )}
            </button>

            {/* Outlined "Test: Kodu Attım" button */}
            <button
              type="button"
              onClick={handleTestSent}
              className="mt-3 w-full min-h-[46px] rounded-xl bg-transparent hover:bg-amber-400/12 active:scale-[0.98] border-2 border-amber-300/80 text-amber-200 font-display text-[14px] font-extrabold cursor-pointer transition-all"
            >
              Test: Kodu Attım
            </button>
          </>
        )}

        {step === 'checking' && (
          <div className="py-10 flex flex-col items-center justify-center animate-soft-pop">
            {/* Spinning yellow ring */}
            <div
              className="w-[74px] h-[74px] rounded-full border-[5px] border-amber-300/20 border-t-yellow-300 animate-spin shadow-[0_0_24px_rgba(250,204,21,0.35)]"
              aria-label="Yükleniyor"
            />
            <p className="mt-6 font-display text-[17px] font-extrabold text-amber-200 leading-snug">
              Kod kontrol ediliyor, bekle...
            </p>
          </div>
        )}

        {step === 'verified' && (
          <div className="py-6 flex flex-col items-center justify-center animate-soft-pop">
            <button
              type="button"
              onClick={handleProfileTap}
              aria-label="Bekleme ekranına geç"
              className="group flex flex-col items-center cursor-pointer focus:outline-none"
            >
              {/* Big orange S circle */}
              <div className="w-[112px] h-[112px] rounded-full bg-gradient-to-br from-orange-300 via-orange-500 to-orange-700 border-4 border-amber-200 shadow-[0_0_32px_rgba(249,115,22,0.72),0_8px_22px_rgba(0,0,0,0.65)] flex items-center justify-center transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
                <span className="font-display text-[56px] font-extrabold text-white leading-none drop-shadow">
                  S
                </span>
              </div>
              <span className="mt-3.5 font-display text-[22px] font-extrabold text-white">
                Sen
              </span>
              <span className="mt-1.5 text-[12px] font-semibold text-amber-200/90">
                Bekleme odasına girmek için resmine dokun
              </span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
