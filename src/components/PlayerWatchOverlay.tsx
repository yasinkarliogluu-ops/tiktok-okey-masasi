import {
  AlertCircle,
  CheckCircle2,
  Eye,
  MessageCircle,
  RotateCcw,
  X,
} from 'lucide-react';

import { FLOW_STEP_DESCRIPTIONS } from '../utils/playerFlow';

export interface WatchErrorEntry {
  step: number;
  message: string;
}

export const WATCH_STEP_DESCRIPTIONS = FLOW_STEP_DESCRIPTIONS;

interface PlayerWatchTopBarProps {
  currentStep: number;
  completed: boolean;
  commentBubbleText: string | null;
  onRestart: () => void;
  onClose: () => void;
}

export function PlayerWatchTopBar({
  currentStep,
  completed,
  commentBubbleText,
  onRestart,
  onClose,
}: PlayerWatchTopBarProps) {
  const stepText =
    WATCH_STEP_DESCRIPTIONS[currentStep] || WATCH_STEP_DESCRIPTIONS[1];

  return (
    <>
      <div
        role="region"
        aria-label="Oyuncu Gözüyle İzle Durum Çubuğu"
        className="relative z-[75] mx-2 mt-1 rounded-2xl bg-black/92 backdrop-blur-md border-2 border-amber-300/85 px-3 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.85)] animate-soft-pop"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-amber-300">
            <Eye className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display text-[11px] font-extrabold tracking-wide uppercase">
              Oyuncu Gözüyle İzle
            </span>
            <span className="rounded-full bg-amber-400 text-[#221102] px-2 py-[1px] text-[10px] font-extrabold tabular-nums">
              {completed ? 'Tamamlandı' : `Adım ${currentStep}/8`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRestart}
              title="Baştan İzle"
              className="rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/60 px-2 py-0.5 text-[10.5px] font-extrabold text-amber-200 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Tekrar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="İzlemeyi Kapat"
              className="rounded-lg bg-white/10 hover:bg-rose-500/30 border border-white/20 px-2 py-0.5 text-[10.5px] font-extrabold text-white flex items-center gap-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>Kapat</span>
            </button>
          </div>
        </div>

        <p className="mt-1 text-[12px] font-extrabold text-yellow-200 leading-snug">
          {stepText}
        </p>

        {/* Progress dots 1..8 */}
        <div className="mt-1.5 grid grid-cols-8 gap-1">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((num) => (
            <span
              key={num}
              className={`h-1 rounded-full transition-all ${
                num < currentStep || completed
                  ? 'bg-emerald-400'
                  : num === currentStep
                  ? 'bg-amber-300 animate-pulse'
                  : 'bg-white/20'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Step 3 Floating TikTok Comment Bubble */}
      {commentBubbleText && (
        <div className="fixed top-[140px] left-1/2 -translate-x-1/2 z-[80] pointer-events-none w-[90%] max-w-[340px] flex justify-center animate-soft-pop">
          <div className="inline-flex items-center gap-2 rounded-full bg-black/90 border-2 border-sky-400 px-4 py-2 shadow-[0_0_24px_rgba(56,189,248,0.65)]">
            <MessageCircle className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="text-[12px] font-extrabold text-amber-300">
              TikTok Yorum (Sen):
            </span>
            <span className="font-display text-[14px] font-extrabold text-white tracking-wider">
              {commentBubbleText}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

interface PlayerWatchErrorLogProps {
  errors: WatchErrorEntry[];
  completed: boolean;
}

export function PlayerWatchErrorLog({
  errors,
  completed,
}: PlayerWatchErrorLogProps) {
  const hasErrors = errors.length > 0;

  return (
    <div
      role="status"
      aria-label="Hata Günlüğü"
      className={`relative z-[75] mx-2 mb-2 mt-1 rounded-xl border px-3 py-2 shadow-lg animate-soft-pop ${
        hasErrors
          ? 'bg-rose-950/95 border-rose-400 text-rose-100'
          : 'bg-emerald-950/92 border-emerald-400/80 text-emerald-200'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {hasErrors ? (
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
          )}
          <span className="text-[11.5px] font-extrabold">
            Hata Günlüğü: {hasErrors ? `${errors.length} Hata` : 'Hata yok'}
          </span>
        </div>
        {!hasErrors && completed && (
          <span className="text-[10px] font-bold text-emerald-300/90">
            8/8 Adım Başarılı
          </span>
        )}
      </div>

      {hasErrors && (
        <ul className="mt-1 space-y-0.5 text-[11px] font-bold text-rose-200">
          {errors.map((err, idx) => (
            <li key={idx}>
              Adım {err.step}: {err.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
