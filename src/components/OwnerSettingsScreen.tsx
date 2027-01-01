import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Eye,
  MessageSquarePlus,
  Play,
  RotateCcw,
  Settings,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AdminSettings } from '../types/okey';
import {
  playChimeSound,
  playTileClickSound,
  unlockAudioAndSpeech,
  waitForSpeechIdle,
} from '../utils/audio';
import { PLAYER_FLOW_COPY, speakFlowLine } from '../utils/playerFlow';
import { INITIAL_PLAYERS } from '../utils/okeyLogic';

type AdminTestStep = 'code' | 'checking' | 'verified';

interface OwnerSettingsScreenProps {
  settings: AdminSettings;
  onUpdateSettings: (partial: Partial<AdminSettings>) => void;
  activeCode: string;
  onCodeIssued: (code: string) => void;
  onEnterWaitingWithTestBots: () => void;
  onStartPlayerWatch: () => void;
}

export function OwnerSettingsScreen({
  settings,
  onUpdateSettings,
  activeCode,
  onCodeIssued,
  onEnterWaitingWithTestBots,
  onStartPlayerWatch,
}: OwnerSettingsScreenProps) {
  const [testCode, setTestCode] = useState(activeCode);
  const [copied, setCopied] = useState(false);
  const [testStep, setTestStep] = useState<AdminTestStep>('code');
  const [canTapTestProfile, setCanTapTestProfile] = useState(false);

  const copyTimerRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);
  const canTapTestProfileRef = useRef(false);
  const onCodeIssuedRef = useRef(onCodeIssued);

  useEffect(() => {
    onCodeIssuedRef.current = onCodeIssued;
  }, [onCodeIssued]);

  useEffect(() => {
    setTestCode(activeCode);
  }, [activeCode]);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const issueTestCode = async () => {
    unlockAudioAndSpeech();
    try {
      const res = await fetch('/api/code/issue', { method: 'POST' });
      const data = (res.ok ? await res.json() : null) as { code?: string } | null;
      const nextCode =
        data?.code || String(Math.floor(1000 + Math.random() * 9000));
      setTestCode(nextCode);
      onCodeIssuedRef.current(nextCode);
    } catch {
      const fallback = String(Math.floor(1000 + Math.random() * 9000));
      setTestCode(fallback);
      onCodeIssuedRef.current(fallback);
    }
    setTestStep('code');
    playTileClickSound();
  };

  useEffect(() => {
    if (!testCode) {
      issueTestCode();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopyTestCode = () => {
    unlockAudioAndSpeech();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(testCode).catch(() => {});
    }
    playTileClickSound();
    setCopied(true);
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleTestCommented = async () => {
    unlockAudioAndSpeech();
    canTapTestProfileRef.current = false;
    setCanTapTestProfile(false);
    setTestStep('checking');
    playTileClickSound();

    const checkingSpeech = speakFlowLine(PLAYER_FLOW_COPY.checkingCode, {
      mutedDelayMs: 900,
    });

    try {
      await fetch('/api/tiktok/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: INITIAL_PLAYERS.sen.name,
          text: testCode,
          avatarUrl: INITIAL_PLAYERS.sen.avatarUrl,
          targetCode: testCode,
          isAdminTest: true,
        }),
      });
    } catch {
      // keep test flow responsive even on transient error
    }

    await checkingSpeech;
    await waitForSpeechIdle();
    if (unmountedRef.current) return;

    playChimeSound();
    setTestStep('verified');
    await speakFlowLine(PLAYER_FLOW_COPY.verifiedTapPrompt, {
      mutedDelayMs: 900,
    });
    if (unmountedRef.current) return;
    canTapTestProfileRef.current = true;
    setCanTapTestProfile(true);
  };

  const handleTestProfileTap = async () => {
    if (!canTapTestProfileRef.current) return;
    unlockAudioAndSpeech();
    playChimeSound();
    try {
      await fetch('/api/tiktok/enter-waiting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: INITIAL_PLAYERS.sen.name,
          avatarUrl: INITIAL_PLAYERS.sen.avatarUrl,
        }),
      });
    } catch {
      // ignore
    }
    onEnterWaitingWithTestBots();
  };

  return (
    <section
      aria-label="Sahibi Ayar ve Test Sayfası"
      className="flex-1 flex flex-col gap-3 px-3 py-2 select-none animate-soft-pop overflow-y-auto"
    >
      {/* SETTINGS CARD */}
      <div className="w-full rounded-3xl bg-black/65 backdrop-blur-md border-2 border-amber-400/60 p-4 shadow-[0_14px_32px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-amber-300" />
            <h2 className="gold-title-glow font-display text-[17px] font-extrabold">
              Yayın & Oyun Ayarları
            </h2>
          </div>
          <span className="rounded-full bg-amber-400/15 border border-amber-300/50 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
            Sadece Sahibi
          </span>
        </div>

        <div className="space-y-2.5">
          {/* 1. Kod Süresi (saniye) */}
          <div className="flex items-center justify-between rounded-xl bg-black/55 border border-white/15 px-3 py-2">
            <span className="text-[12px] font-bold text-amber-100">
              Kod Süresi (sn)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    codeDurationSeconds: Math.max(
                      10,
                      settings.codeDurationSeconds - 5
                    ),
                  })
                }
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-amber-400/25 text-white font-extrabold cursor-pointer"
              >
                -
              </button>
              <input
                type="number"
                min={10}
                max={300}
                value={settings.codeDurationSeconds}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) {
                    onUpdateSettings({
                      codeDurationSeconds: Math.max(10, Math.min(300, val)),
                    });
                  }
                }}
                aria-label="Kod Süresi"
                className="w-14 h-7 rounded-lg bg-black/80 border border-amber-300/60 text-center text-[13px] font-extrabold text-yellow-200 tabular-nums focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    codeDurationSeconds: Math.min(
                      300,
                      settings.codeDurationSeconds + 5
                    ),
                  })
                }
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-amber-400/25 text-white font-extrabold cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          {/* 2. Sayaç Süresi (saniye) */}
          <div className="flex items-center justify-between rounded-xl bg-black/55 border border-white/15 px-3 py-2">
            <span className="text-[12px] font-bold text-amber-100">
              Sayaç Süresi (sn)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    countdownSeconds: Math.max(
                      5,
                      settings.countdownSeconds - 5
                    ),
                  })
                }
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-amber-400/25 text-white font-extrabold cursor-pointer"
              >
                -
              </button>
              <input
                type="number"
                min={5}
                max={300}
                value={settings.countdownSeconds}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isNaN(val)) {
                    onUpdateSettings({
                      countdownSeconds: Math.max(5, Math.min(300, val)),
                    });
                  }
                }}
                aria-label="Sayaç Süresi"
                className="w-14 h-7 rounded-lg bg-black/80 border border-amber-300/60 text-center text-[13px] font-extrabold text-yellow-200 tabular-nums focus:outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    countdownSeconds: Math.min(
                      300,
                      settings.countdownSeconds + 5
                    ),
                  })
                }
                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-amber-400/25 text-white font-extrabold cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          {/* 3. Kaç Oyuncu Seçilecek */}
          <div className="flex items-center justify-between rounded-xl bg-black/55 border border-white/15 px-3 py-2">
            <span className="text-[12px] font-bold text-amber-100 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-amber-300" />
              Kaç Oyuncu Seçilecek
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ selectedPlayerCount: cnt })
                  }
                  className={`w-7 h-7 rounded-lg text-[12px] font-extrabold cursor-pointer transition-all ${
                    settings.selectedPlayerCount === cnt
                      ? 'bg-amber-400 text-[#221102] shadow-sm'
                      : 'bg-white/10 text-amber-100 hover:bg-white/20'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Ses Açık / Kapalı */}
          <div className="flex items-center justify-between rounded-xl bg-black/55 border border-white/15 px-3 py-2">
            <span className="text-[12px] font-bold text-amber-100 flex items-center gap-1.5">
              {settings.voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-rose-300" />
              )}
              Kadın Sesi
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ voiceEnabled: !settings.voiceEnabled })
              }
              className={`min-w-[80px] h-7 rounded-lg px-2.5 text-[11px] font-extrabold cursor-pointer transition-all ${
                settings.voiceEnabled
                  ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-200'
                  : 'bg-rose-500/25 border border-rose-400/80 text-rose-200'
              }`}
            >
              {settings.voiceEnabled ? 'Açık' : 'Kapalı'}
            </button>
          </div>

          {/* 5. Beğeni Sıralaması Açık / Kapalı */}
          <div className="flex items-center justify-between rounded-xl bg-black/55 border border-white/15 px-3 py-2">
            <span className="text-[12px] font-bold text-amber-100">
              Beğeni Sıralaması
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  likeRankingEnabled: !settings.likeRankingEnabled,
                })
              }
              className={`min-w-[80px] h-7 rounded-lg px-2.5 text-[11px] font-extrabold cursor-pointer transition-all ${
                settings.likeRankingEnabled
                  ? 'bg-emerald-500/25 border border-emerald-400/80 text-emerald-200'
                  : 'bg-rose-500/25 border border-rose-400/80 text-rose-200'
              }`}
            >
              {settings.likeRankingEnabled ? 'Açık' : 'Kapalı'}
            </button>
          </div>
        </div>
      </div>

      {/* OWNER TEST FLOW CARD */}
      <div className="w-full rounded-3xl bg-black/65 backdrop-blur-md border-2 border-amber-400/60 p-4 text-center shadow-[0_14px_32px_rgba(0,0,0,0.7)]">
        <div className="flex items-center justify-between mb-2">
          <h3 className="gold-title-glow font-display text-[16px] font-extrabold">
            Sahibi Test Akışı
          </h3>
          <button
            type="button"
            onClick={issueTestCode}
            className="flex items-center gap-1 rounded-full bg-white/10 hover:bg-amber-400/25 border border-amber-300/40 px-2.5 py-1 text-[10.5px] font-bold text-amber-200 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Yeni Kod</span>
          </button>
        </div>

        {testStep === 'code' && (
          <div className="flex flex-col items-center animate-soft-pop">
            <div className="gold-title-glow font-display text-[38px] font-extrabold tracking-[0.16em] leading-none tabular-nums my-1">
              {testCode}
            </div>
            <div className="mt-2 w-full grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyTestCode}
                className="min-h-[42px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-[#221102] font-display text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:scale-[0.98]"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" strokeWidth={3} />
                    <span>{PLAYER_FLOW_COPY.codeCopiedLabel}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>{PLAYER_FLOW_COPY.copyButtonLabel}</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleTestCommented}
                className="min-h-[42px] rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border border-emerald-200/70 font-display text-[13px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:scale-[0.98]"
              >
                <MessageSquarePlus className="w-4 h-4 shrink-0" />
                <span>Yoruma Yazdım</span>
              </button>
            </div>
          </div>
        )}

        {testStep === 'checking' && (
          <div className="py-5 flex flex-col items-center justify-center animate-soft-pop">
            <div className="w-[54px] h-[54px] rounded-full border-[4px] border-amber-300/20 border-t-yellow-300 animate-spin" />
            <p className="mt-3 gold-title-glow font-display text-[19px] font-extrabold">
              {PLAYER_FLOW_COPY.checkingCode}
            </p>
          </div>
        )}

        {testStep === 'verified' && (
          <div className="py-3 flex flex-col items-center justify-center animate-soft-pop">
            <button
              type="button"
              onClick={handleTestProfileTap}
              disabled={!canTapTestProfile}
              className={`group flex flex-col items-center focus:outline-none ${
                canTapTestProfile ? 'cursor-pointer' : 'cursor-wait opacity-90'
              }`}
            >
              <div className="relative w-[84px] h-[84px] rounded-full overflow-hidden bg-gradient-to-br from-orange-300 via-orange-500 to-orange-700 border-4 border-amber-200 shadow-[0_0_28px_rgba(249,115,22,0.85)] flex items-center justify-center transition-transform group-hover:scale-105 active:scale-95">
                <span className="font-display text-[36px] font-extrabold text-white">
                  {INITIAL_PLAYERS.sen.name.charAt(0).toUpperCase()}
                </span>
                {INITIAL_PLAYERS.sen.avatarUrl && (
                  <img
                    src={INITIAL_PLAYERS.sen.avatarUrl}
                    alt={INITIAL_PLAYERS.sen.name}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
              </div>
              <span className="mt-2 font-display text-[18px] font-extrabold text-white">
                {INITIAL_PLAYERS.sen.name}
              </span>
              <span className="mt-1.5 text-[12.5px] font-extrabold text-amber-200 bg-amber-400/20 border border-amber-300/60 rounded-full px-3.5 py-1">
                {PLAYER_FLOW_COPY.verifiedTapPrompt}
              </span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            unlockAudioAndSpeech();
            onEnterWaitingWithTestBots();
          }}
          className="mt-3 w-full min-h-[38px] rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/50 text-amber-200 font-display text-[12px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Bot className="w-4 h-4 shrink-0" />
          <span>Bekleme Odasında Botlarla Test Et</span>
        </button>
      </div>

      {/* OYUNCU GÖZÜYLE İZLE (SADECE SAHİBİ) */}
      <div className="w-full rounded-3xl bg-gradient-to-b from-[#2f1152]/90 to-black/80 backdrop-blur-md border-2 border-amber-300/75 p-4 text-center shadow-[0_14px_32px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-center gap-2 mb-1.5">
          <Eye className="w-4 h-4 text-amber-300" />
          <h3 className="gold-title-glow font-display text-[17px] font-extrabold">
            Oyuncu Gözüyle İzle
          </h3>
        </div>
        <p className="text-[11.5px] font-semibold text-amber-100/80 leading-snug mb-3">
          Normal oyuncunun tüm adımlarını canlı ekranlar üzerinden sesli olarak izleyin ve hata kontrolü yapın.
        </p>
        <button
          type="button"
          onClick={() => {
            unlockAudioAndSpeech();
            onStartPlayerWatch();
          }}
          className="w-full min-h-[44px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-[#221102] border border-yellow-100 font-display text-[14px] font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-[0_6px_18px_rgba(250,204,21,0.42)] hover:brightness-110 active:scale-[0.98]"
        >
          <Play className="w-4 h-4 fill-[#221102] shrink-0" />
          <span>İzlemeyi Başlat</span>
        </button>
      </div>
    </section>
  );
}
