import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Eye,
  Heart,
  Link2,
  MousePointerClick,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import avatarElif from '../assets/images/avatar_elif_1798725640190.jpg';
import {
  clearSpeechQueue,
  playChimeSound,
  playCountdownTickSound,
  playTileClickSound,
  playTileDiscardSound,
  setVoiceEnabled,
  speakTurkishAsync,
  TURKISH_COUNTDOWN_WORDS,
  unlockAudioAndSpeech,
} from '../utils/audio';
import { INITIAL_PLAYERS } from '../utils/okeyLogic';

interface IntroVideoModalProps {
  onClose: () => void;
}

type SceneId =
  | 'tiktok_profile'
  | 'link_code'
  | 'live_comment'
  | 'link_checking'
  | 'link_profile'
  | 'waiting_room'
  | 'broadcast'
  | 'game_countdown'
  | 'game_demo';

const DEMO_CODE = '4827';

const STEP_LABELS: Record<number, string> = {
  1: 'Adım 1: TikTok profildeki linke tıkla',
  2: 'Adım 2: Link açılır, kodu kopyala',
  3: 'Adım 3: Yayın yorumuna kodu yaz ve gönder',
  4: 'Adım 4: Tekrar TikTok profilden linke tıkla',
  5: 'Adım 5: Kod kontrol ediliyor',
  6: 'Adım 6: Profil resmini tıkla ve giriş yap',
  7: 'Adım 7: Bekleme odasında koltuklar dolar',
  8: 'Adım 8: Yayın ekranı, sıralamalar ve 59-58-57 sayımı',
  9: 'Adım 9: Oyun başlıyor, 9-8-7 sayımı ve taş çekip atma',
};

const DEMO_SEATS = [
  {
    id: 'ahmet',
    name: 'Ahmet',
    avatar: avatarElif,
    ring: 'from-sky-200 via-sky-500 to-blue-700',
    pos: '-top-[26px] left-1/2 -translate-x-1/2',
    votes: 14,
    likes: 420,
  },
  {
    id: 'mehmet',
    name: 'Mehmet',
    avatar: INITIAL_PLAYERS.baran.avatarUrl,
    ring: 'from-pink-200 via-fuchsia-500 to-purple-700',
    pos: 'top-1/2 -translate-y-1/2 -left-[2px]',
    votes: 22,
    likes: 385,
  },
  {
    id: 'ayse',
    name: 'Ayşe',
    avatar: INITIAL_PLAYERS.zeynep.avatarUrl,
    ring: 'from-emerald-200 via-emerald-500 to-green-700',
    pos: 'top-1/2 -translate-y-1/2 -right-[2px]',
    votes: 9,
    likes: 310,
  },
  {
    id: 'sen',
    name: 'Sen',
    avatar: INITIAL_PLAYERS.sen.avatarUrl,
    ring: 'from-yellow-200 via-amber-400 to-orange-600',
    pos: '-bottom-[28px] left-1/2 -translate-x-1/2',
    votes: 31,
    likes: 540,
  },
];

interface DemoTile {
  id: string;
  label: string;
  colorClass: string;
  dotColor: string;
}

const INITIAL_DEMO_RACK: DemoTile[] = [
  { id: 't1', label: '7', colorClass: 'text-rose-600', dotColor: 'bg-rose-500' },
  { id: 't2', label: '8', colorClass: 'text-rose-600', dotColor: 'bg-rose-500' },
  { id: 't3', label: '9', colorClass: 'text-rose-600', dotColor: 'bg-rose-500' },
  { id: 't4', label: '11', colorClass: 'text-zinc-900', dotColor: 'bg-zinc-900' },
  { id: 't5', label: '11', colorClass: 'text-sky-600', dotColor: 'bg-sky-500' },
  { id: 't6', label: '11', colorClass: 'text-amber-500', dotColor: 'bg-amber-400' },
  { id: 't7', label: '3', colorClass: 'text-sky-600', dotColor: 'bg-sky-500' },
];

const DRAWN_DEMO_TILE: DemoTile = {
  id: 'drawn-1',
  label: '10',
  colorClass: 'text-rose-600',
  dotColor: 'bg-rose-500',
};

const DISCARD_DEMO_TILE: DemoTile = {
  id: 't7',
  label: '3',
  colorClass: 'text-sky-600',
  dotColor: 'bg-sky-500',
};

/**
 * Standalone promotional walkthrough video ("Oyuncu Gözüyle İzle / Tanıtım").
 * Completely isolated from normal player entry and backend APIs.
 * Every step strictly awaits Turkish female voice completion before advancing.
 */
export function IntroVideoModal({ onClose }: IntroVideoModalProps) {
  const [runKey, setRunKey] = useState(0);
  const [step, setStep] = useState(1);
  const [scene, setScene] = useState<SceneId>('tiktok_profile');
  const [completed, setCompleted] = useState(false);

  // Scene interactive visual states
  const [tapActive, setTapActive] = useState(false);
  const [copied, setCopied] = useState(false);
  const [typedCode, setTypedCode] = useState('');
  const [commentSent, setCommentSent] = useState(false);
  const [seatedIds, setSeatedIds] = useState<string[]>(['sen']);
  const [flashSeatId, setFlashSeatId] = useState<string | null>(null);
  const [broadcastSec, setBroadcastSec] = useState(59);
  const [countdownNum, setCountdownNum] = useState<number | null>(null);
  const [rackTiles, setRackTiles] = useState<DemoTile[]>(INITIAL_DEMO_RACK);
  const [deckCount, setDeckCount] = useState(38);
  const [discardedTile, setDiscardedTile] = useState<DemoTile | null>(null);
  const [gameActionNote, setGameActionNote] = useState<string | null>(null);
  const copySkipResolverRef = useRef<(() => void) | null>(null);
  const copyClickedByUserRef = useRef(false);

  const resetVisuals = useCallback(() => {
    setStep(1);
    setScene('tiktok_profile');
    setCompleted(false);
    setTapActive(false);
    setCopied(false);
    setTypedCode('');
    setCommentSent(false);
    setSeatedIds(['sen']);
    setFlashSeatId(null);
    setBroadcastSec(59);
    setCountdownNum(null);
    setRackTiles(INITIAL_DEMO_RACK);
    setDeckCount(38);
    setDiscardedTile(null);
    setGameActionNote(null);
    copyClickedByUserRef.current = false;
    copySkipResolverRef.current = null;
  }, []);

  const handleDemoCopyClick = useCallback(() => {
    if (scene !== 'link_code') return;
    unlockAudioAndSpeech();
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(DEMO_CODE).catch(() => {});
    }
    copyClickedByUserRef.current = true;
    setCopied(true);
    playTileClickSound();
    clearSpeechQueue(true);
    if (copySkipResolverRef.current) {
      copySkipResolverRef.current();
    }
  }, [scene]);

  const handleRestart = useCallback(() => {
    unlockAudioAndSpeech();
    clearSpeechQueue(true);
    resetVisuals();
    setRunKey((prev) => prev + 1);
  }, [resetVisuals]);

  const handleClose = useCallback(() => {
    clearSpeechQueue(true);
    onClose();
  }, [onClose]);

  useEffect(() => {
    unlockAudioAndSpeech();
    setVoiceEnabled(true);
    clearSpeechQueue(true);

    let cancelled = false;
    const timers: number[] = [];
    const waitMs = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, ms);
        timers.push(id);
      });

    const say = async (text: string, fallbackMs = 1100) => {
      if (cancelled) return;
      await speakTurkishAsync(text, { mutedDelayMs: fallbackMs });
    };

    const pulseTap = async (holdMs = 550) => {
      if (cancelled) return;
      setTapActive(true);
      playTileClickSound();
      await waitMs(holdMs);
      if (cancelled) return;
      setTapActive(false);
    };

    (async () => {
      // ADIM 1: TikTok profili + "Profildeki linke tıkla" + linke tıklama
      setStep(1);
      setScene('tiktok_profile');
      setTapActive(false);
      await waitMs(200);
      await say('Profildeki linke tıkla.', 1300);
      if (cancelled) return;
      await pulseTap(650);
      await waitMs(250);
      if (cancelled) return;

      // ADIM 2: Link sayfası + kod + "Şu kodu kopyala" + kopyalandı
      // (Test amaçlı: Kodu Kopyala'ya basınca akış hemen devam eder)
      setStep(2);
      setScene('link_code');
      setCopied(false);
      copyClickedByUserRef.current = false;
      await waitMs(250);
      if (cancelled) return;
      if (!copyClickedByUserRef.current) {
        await new Promise<void>((resolve) => {
          let finished = false;
          const done = () => {
            if (finished) return;
            finished = true;
            copySkipResolverRef.current = null;
            resolve();
          };
          copySkipResolverRef.current = done;
          (async () => {
            await say('Link sayfası açıldı. Şu kodu kopyala.', 1600);
            if (cancelled || finished) return;
            await pulseTap(500);
            if (cancelled || finished) return;
            done();
          })();
        });
      }
      if (cancelled) return;
      setCopied(true);
      playChimeSound();
      if (copyClickedByUserRef.current) {
        clearSpeechQueue(true);
      }
      await say('Kod kopyalandı.', 1000);
      await waitMs(250);
      if (cancelled) return;

      // ADIM 3: Yayın sayfasına dön + yorum kısmına kod yazılsın + gönderilsin
      setStep(3);
      setScene('live_comment');
      setTypedCode('');
      setCommentSent(false);
      await waitMs(200);
      await say('Yayın sayfasına dön, yorum kısmına kodu yaz ve gönder.', 1900);
      if (cancelled) return;
      for (let i = 1; i <= DEMO_CODE.length; i += 1) {
        setTypedCode(DEMO_CODE.slice(0, i));
        playTileClickSound();
        await waitMs(210);
        if (cancelled) return;
      }
      await pulseTap(450);
      if (cancelled) return;
      setCommentSent(true);
      playChimeSound();
      await say('Yorum gönderildi.', 1000);
      await waitMs(300);
      if (cancelled) return;

      // ADIM 4: Tekrar TikTok profilden linke tıklansın
      setStep(4);
      setScene('tiktok_profile');
      setTapActive(false);
      await waitMs(200);
      await say('Tekrar TikTok profilden linke tıkla.', 1500);
      if (cancelled) return;
      await pulseTap(650);
      await waitMs(250);
      if (cancelled) return;

      // ADIM 5: Bu sefer kod kısmı gelmesin, "Kod kontrol ediliyor" yazısı ve sesi
      setStep(5);
      setScene('link_checking');
      await waitMs(200);
      await say('Bu sefer kod kısmı gelmez. Kod kontrol ediliyor.', 1900);
      await waitMs(350);
      if (cancelled) return;

      // ADIM 6: "Profil resmini tıkla" + resme tıklansın + sayfaya girilsin
      setStep(6);
      setScene('link_profile');
      setTapActive(false);
      await waitMs(200);
      await say('Profil resmini tıkla.', 1400);
      if (cancelled) return;
      await pulseTap(650);
      playChimeSound();
      await waitMs(250);
      if (cancelled) return;

      // ADIM 7: Bekleme odası açılsın, kişiler tek tek gelsin, koltuklar dolsun
      setStep(7);
      setScene('waiting_room');
      setSeatedIds(['sen']);
      await waitMs(250);
      await say('Bekleme odası açıldı. Oyuncular tek tek geliyor.', 1800);
      if (cancelled) return;

      for (const s of [
        { id: 'ahmet', name: 'Ahmet' },
        { id: 'mehmet', name: 'Mehmet' },
        { id: 'ayse', name: 'Ayşe' },
      ]) {
        setSeatedIds((prev) => [...prev, s.id]);
        setFlashSeatId(s.id);
        playChimeSound();
        await say(`${s.name} masaya oturdu.`, 1100);
        if (cancelled) return;
        setFlashSeatId(null);
        await waitMs(200);
        if (cancelled) return;
      }

      // ADIM 8: Yayın ekranı (ortada kod, sağ üst beğeni, sol üst EN ÇOK OY, isimler sayılsın, 59 58 57)
      setStep(8);
      setScene('broadcast');
      setBroadcastSec(59);
      await waitMs(250);
      await say(
        'Yayın ekranında masanın ortasında kod görünür. Sağ üstte beğeni sıralaması, sol üstte en çok oy listesi vardır.',
        2800
      );
      if (cancelled) return;
      await say('Seçilen isimler: Ahmet, Mehmet, Ayşe ve Sen.', 1900);
      if (cancelled) return;

      for (const sec of [59, 58, 57]) {
        setBroadcastSec(sec);
        playCountdownTickSound(sec === 57 ? 3 : 6);
        await say(String(sec), 850);
        if (cancelled) return;
      }

      // ADIM 9: "Oyun başlıyor" -> 9 8 7 -> oyun masası -> taş çekip atma -> bitiş anlatımı
      setStep(9);
      setScene('game_countdown');
      setCountdownNum(null);
      await say('Oyun başlıyor.', 1200);
      if (cancelled) return;

      for (const num of [9, 8, 7]) {
        setCountdownNum(num);
        if (num <= 7) {
          playChimeSound();
        } else {
          playCountdownTickSound(num);
        }
        await say(TURKISH_COUNTDOWN_WORDS[num] || String(num), 900);
        if (cancelled) return;
      }

      setScene('game_demo');
      setRackTiles(INITIAL_DEMO_RACK);
      setDeckCount(38);
      setDiscardedTile(null);
      setGameActionNote('Taşlar dağıtıldı');
      await waitMs(250);
      await say('Oyun masası açıldı ve taşlar dağıtıldı.', 1700);
      if (cancelled) return;

      // Taş çekme gösterimi
      setGameActionNote('Desteden taş çekiliyor...');
      await say('Sıra sana gelince desteden bir taş çekersin.', 1700);
      if (cancelled) return;
      playTileClickSound();
      setDeckCount(37);
      setRackTiles((prev) => [...prev, DRAWN_DEMO_TILE]);
      setGameActionNote('10 Kırmızı desteden alındı');
      await waitMs(550);
      if (cancelled) return;

      // Taş atma gösterimi
      setGameActionNote('Bir taş masaya atılıyor...');
      await say('Sonra istemediğin bir taşı masaya atarsın.', 1700);
      if (cancelled) return;
      playTileDiscardSound();
      setRackTiles((prev) => prev.filter((t) => t.id !== DISCARD_DEMO_TILE.id));
      setDiscardedTile(DISCARD_DEMO_TILE);
      setGameActionNote('3 Mavi masaya atıldı');
      await waitMs(550);
      if (cancelled) return;

      setGameActionNote('Tanıtım tamamlandı!');
      setCompleted(true);
      playChimeSound();
      await say(
        'Elin bitince oyunu kazanırsın. Tanıtım tamamlandı, istersen tekrar izleyebilirsin.',
        2300
      );
    })();

    return () => {
      cancelled = true;
      copySkipResolverRef.current = null;
      timers.forEach((id) => window.clearTimeout(id));
      clearSpeechQueue(true);
    };
  }, [runKey]);

  const sortedVotes = [...DEMO_SEATS].sort((a, b) => b.votes - a.votes);
  const sortedLikes = [...DEMO_SEATS].sort((a, b) => b.likes - a.likes);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tanıtım Videosu"
      className="fixed inset-0 z-[100] flex justify-center bg-[#120420]/96 backdrop-blur-md select-none"
    >
      <div className="relative w-full max-w-[440px] h-dvh flex flex-col justify-between px-3 py-3 overflow-y-auto bg-[radial-gradient(circle_at_top,#4d1b78_0%,#210838_55%,#0e021a_100%)] border-x border-amber-400/25 shadow-2xl">
        {/* TOP VIDEO STEP BAR */}
        <header className="rounded-2xl bg-black/88 border-2 border-amber-300/80 px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-amber-300 min-w-0">
              <Eye className="w-4 h-4 shrink-0" />
              <span className="font-display text-[11.5px] font-extrabold tracking-wide uppercase truncate">
                Tanıtım Videosu
              </span>
              <span className="shrink-0 rounded-full bg-amber-400 text-[#221102] px-2 py-[1px] text-[10px] font-extrabold tabular-nums">
                {completed ? 'Bitti' : `${step}/9`}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleRestart}
                className="rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/60 px-2 py-1 text-[10.5px] font-extrabold text-amber-200 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Tekrar</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Kapat"
                className="rounded-lg bg-white/10 hover:bg-rose-500/30 border border-white/25 px-2 py-1 text-[10.5px] font-extrabold text-white flex items-center gap-0.5 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Kapat</span>
              </button>
            </div>
          </div>

          <p className="mt-1.5 text-[12.5px] font-extrabold text-yellow-200 leading-snug">
            {STEP_LABELS[step]}
          </p>

          {/* 9-step progress bar */}
          <div className="mt-2 grid grid-cols-9 gap-1">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <span
                key={num}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  num < step || completed
                    ? 'bg-emerald-400'
                    : num === step
                    ? 'bg-amber-300 animate-pulse'
                    : 'bg-white/20'
                }`}
              />
            ))}
          </div>
        </header>

        {/* CENTER VIDEO STAGE */}
        <main className="my-auto py-3 flex flex-col items-center justify-center w-full">
          {/* Brand title matching the real app */}
          <div className="flex flex-col items-center mb-3">
            <Crown
              className="w-5 h-5 text-amber-300 fill-amber-400 drop-shadow-[0_2px_8px_rgba(250,204,21,0.95)] -mb-1"
              strokeWidth={2.2}
            />
            <span className="gold-title-glow font-display text-[22px] font-extrabold tracking-wide leading-tight">
              TikTok Okey Masası
            </span>
          </div>

          {/* SCENE 1 & 4: TIKTOK PROFILE */}
          {scene === 'tiktok_profile' && (
            <div className="w-full max-w-[330px] rounded-3xl bg-zinc-950/95 border-2 border-white/20 p-5 text-center shadow-[0_18px_40px_rgba(0,0,0,0.85)] animate-soft-pop">
              <div className="mx-auto w-[76px] h-[76px] rounded-full p-[3px] bg-gradient-to-tr from-rose-500 via-amber-400 to-cyan-400 shadow-[0_0_24px_rgba(250,204,21,0.45)]">
                <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 flex items-center justify-center border-2 border-black">
                  <Crown className="w-8 h-8 text-amber-300 fill-amber-400" />
                </div>
              </div>
              <p className="mt-2.5 font-display text-[17px] font-extrabold text-white">
                @tiktok_okey_masasi
              </p>
              <div className="mt-2 flex items-center justify-center gap-5 text-[11px] font-bold text-zinc-300">
                <span>
                  <strong className="text-white">48.2B</strong> Takipçi
                </span>
                <span>
                  <strong className="text-white">1.4M</strong> Beğeni
                </span>
              </div>
              <p className="mt-2.5 text-[12px] text-zinc-300 leading-snug">
                Canlı Okey turnuvaları her akşam burada! Oyuna katılmak için aşağıdaki linke tıkla:
              </p>

              {/* Bio link target with animated tap cursor */}
              <div className="relative mt-4 flex justify-center">
                <div
                  className={`w-full rounded-xl border-2 px-4 py-2.5 flex items-center justify-center gap-2 transition-all duration-200 ${
                    tapActive
                      ? 'scale-95 bg-amber-400/30 border-yellow-200 shadow-[0_0_28px_rgba(250,204,21,0.8)]'
                      : 'bg-sky-500/15 border-sky-400/80 shadow-[0_0_16px_rgba(56,189,248,0.3)]'
                  }`}
                >
                  <Link2 className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="font-display text-[13px] font-extrabold text-sky-200 underline">
                    tiktokokeymasasi.com
                  </span>
                </div>
                {tapActive && (
                  <span className="pointer-events-none absolute -top-2 -right-2 w-10 h-10 rounded-full bg-yellow-300/40 animate-ping" />
                )}
                <MousePointerClick
                  className={`pointer-events-none absolute -bottom-5 right-6 w-8 h-8 text-yellow-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] transition-transform duration-200 ${
                    tapActive ? 'scale-90 -translate-y-2' : 'translate-y-0'
                  }`}
                />
              </div>

              <p className="mt-7 text-[11px] font-extrabold text-amber-200">
                {step === 4
                  ? 'Yorum gönderdikten sonra tekrar bu linke dokunulur'
                  : 'Profildeki linke dokunarak oyuna başlanır'}
              </p>
            </div>
          )}

          {/* SCENE 2: LINK PAGE + CODE COPY */}
          {scene === 'link_code' && (
            <div className="w-full max-w-[330px] rounded-3xl bg-black/75 border-2 border-amber-400/75 p-5 text-center shadow-[0_18px_42px_rgba(0,0,0,0.8)] animate-soft-pop">
              <div className="text-[11.5px] font-bold text-amber-100/85">
                Canlı Yayın Kodun
              </div>
              <div className="gold-title-glow font-display text-[48px] font-extrabold tracking-[0.16em] leading-tight tabular-nums my-2">
                {DEMO_CODE}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={handleDemoCopyClick}
                  className={`w-full min-h-[46px] rounded-xl font-display text-[15px] font-extrabold flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer hover:brightness-110 active:scale-[0.98] ${
                    copied
                      ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 text-white border border-emerald-200'
                      : 'bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-[#221102]'
                  } ${tapActive ? 'scale-95 brightness-110' : ''}`}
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
                <MousePointerClick
                  className={`pointer-events-none absolute -bottom-5 right-8 w-8 h-8 text-yellow-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] transition-transform duration-200 ${
                    tapActive ? 'scale-90 -translate-y-2' : 'translate-y-0'
                  }`}
                />
              </div>

              <p className="mt-7 text-[12px] font-bold text-amber-200 leading-snug">
                Yukarıdaki kodu kopyala, TikTok canlı yayına yoruma yaz, 1 dakikan var
              </p>
            </div>
          )}

          {/* SCENE 3: LIVE STREAM COMMENT TYPING & SENDING */}
          {scene === 'live_comment' && (
            <div className="w-full max-w-[340px] rounded-3xl bg-gradient-to-b from-[#2b0f47] via-[#19072b] to-black border-2 border-rose-400/60 p-4 shadow-[0_18px_42px_rgba(0,0,0,0.85)] animate-soft-pop flex flex-col justify-between min-h-[290px]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10.5px] font-extrabold text-white">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  CANLI YAYIN
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-200">
                  <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-400" />
                  12.4B
                </span>
              </div>

              <div className="my-3 space-y-2 flex flex-col justify-end flex-1">
                <div className="self-start rounded-full bg-black/65 border border-white/15 px-3 py-1 text-[11.5px] text-white/90">
                  <strong className="text-amber-200">derya:</strong> Süper masa olmuş!
                </div>
                <div className="self-start rounded-full bg-black/65 border border-white/15 px-3 py-1 text-[11.5px] text-white/90">
                  <strong className="text-amber-200">burak:</strong> Ben de geliyorum
                </div>
                {commentSent && (
                  <div className="self-start rounded-full bg-sky-950/90 border-2 border-sky-400 px-3.5 py-1.5 text-[12.5px] font-extrabold text-white shadow-[0_0_18px_rgba(56,189,248,0.65)] animate-soft-pop">
                    <span className="text-amber-300">Sen:</span>{' '}
                    <span className="tracking-widest">{DEMO_CODE}</span>
                  </div>
                )}
              </div>

              <div className="relative flex items-center gap-2">
                <div className="flex-1 h-[40px] rounded-full bg-black/80 border border-white/25 px-3.5 flex items-center text-[14px] font-extrabold tracking-widest text-yellow-200">
                  {typedCode || (
                    <span className="text-white/40 font-semibold tracking-normal text-[12px]">
                      Yorum yaz...
                    </span>
                  )}
                </div>
                <div
                  className={`w-[40px] h-[40px] rounded-full flex items-center justify-center bg-gradient-to-b from-amber-300 to-amber-500 text-[#221102] shadow-md transition-transform ${
                    tapActive ? 'scale-90' : ''
                  }`}
                >
                  <Send className="w-4 h-4" />
                </div>
                <MousePointerClick
                  className={`pointer-events-none absolute -bottom-4 -right-1 w-7 h-7 text-yellow-300 transition-transform duration-200 ${
                    tapActive ? 'scale-90 -translate-y-2' : ''
                  }`}
                />
              </div>
            </div>
          )}

          {/* SCENE 5: KOD KONTROL EDİLİYOR (NO CODE SHOWN) */}
          {scene === 'link_checking' && (
            <div className="w-full max-w-[330px] rounded-3xl bg-black/75 border-2 border-amber-400/75 px-6 py-12 text-center shadow-[0_18px_42px_rgba(0,0,0,0.85)] animate-soft-pop flex flex-col items-center">
              <div className="w-[74px] h-[74px] rounded-full border-[5px] border-amber-300/20 border-t-yellow-300 animate-spin shadow-[0_0_26px_rgba(250,204,21,0.5)]" />
              <p className="mt-6 gold-title-glow font-display text-[23px] font-extrabold tracking-wide">
                Kod kontrol ediliyor
              </p>
              <p className="mt-1.5 text-[12px] font-semibold text-amber-200/75">
                TikTok yayın yorumları taranıyor...
              </p>
            </div>
          )}

          {/* SCENE 6: PROFILE PICTURE TAP */}
          {scene === 'link_profile' && (
            <div className="w-full max-w-[330px] rounded-3xl bg-black/75 border-2 border-amber-400/75 px-6 py-8 text-center shadow-[0_18px_42px_rgba(0,0,0,0.85)] animate-soft-pop flex flex-col items-center">
              <div className="relative">
                <div
                  className={`relative w-[112px] h-[112px] rounded-full overflow-hidden bg-gradient-to-br from-orange-300 via-orange-500 to-orange-700 border-4 border-amber-200 shadow-[0_0_36px_rgba(249,115,22,0.85)] flex items-center justify-center transition-transform duration-200 ${
                    tapActive ? 'scale-92' : 'scale-100'
                  }`}
                >
                  <span className="font-display text-[52px] font-extrabold text-white">
                    S
                  </span>
                  {INITIAL_PLAYERS.sen.avatarUrl && (
                    <img
                      src={INITIAL_PLAYERS.sen.avatarUrl}
                      alt="Sen"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  )}
                </div>
                {tapActive && (
                  <span className="pointer-events-none absolute inset-0 rounded-full border-4 border-yellow-200 animate-ping" />
                )}
                <MousePointerClick
                  className={`pointer-events-none absolute -bottom-3 -right-2 w-8 h-8 text-yellow-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] transition-transform duration-200 ${
                    tapActive ? 'scale-90 -translate-y-2' : ''
                  }`}
                />
              </div>
              <span className="mt-4 font-display text-[22px] font-extrabold text-white">
                Sen
              </span>
              <span className="mt-2 rounded-full bg-amber-400/20 border border-amber-300/70 px-4 py-1.5 text-[13px] font-extrabold text-amber-200">
                Profil resmini tıkla
              </span>
            </div>
          )}

          {/* SCENE 7: WAITING ROOM SEATS FILLING */}
          {scene === 'waiting_room' && (
            <div className="relative w-full py-10 px-2 animate-soft-pop">
              <div className="oval-gold-rim relative w-full h-[200px] rounded-[999px] p-[10px] shadow-[0_0_48px_rgba(251,191,36,0.42),0_18px_36px_rgba(0,0,0,0.85)]">
                <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/75 flex items-center justify-center px-10">
                  <div className="rounded-2xl bg-black/50 border border-amber-300/65 px-4 py-2 text-center">
                    <p className="gold-title-glow font-display text-[15px] font-extrabold">
                      Bekleme Odası
                    </p>
                    <p className="text-[11px] font-bold text-amber-200/85 tabular-nums">
                      {seatedIds.length}/4 Oyuncu Oturdu
                    </p>
                  </div>
                </div>
              </div>

              {DEMO_SEATS.map((seat) => {
                const isSeated = seatedIds.includes(seat.id);
                const isFlashing = flashSeatId === seat.id;
                return (
                  <div
                    key={seat.id}
                    className={`absolute ${seat.pos} z-20 flex flex-col items-center`}
                  >
                    <div className="relative">
                      {isFlashing && (
                        <span className="pointer-events-none absolute inset-0 rounded-full border-[3px] border-yellow-200 animate-ping" />
                      )}
                      {isSeated ? (
                        <div
                          className={`w-[58px] h-[58px] rounded-full p-[3px] bg-gradient-to-br ${seat.ring} shadow-[0_0_20px_rgba(251,191,36,0.75)] animate-soft-pop`}
                        >
                          <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border border-white/75 flex items-center justify-center">
                            <span className="font-display text-[18px] font-extrabold text-amber-200">
                              {seat.name.charAt(0)}
                            </span>
                            {seat.avatar && (
                              <img
                                src={seat.avatar}
                                alt={seat.name}
                                className="absolute inset-0 w-full h-full object-cover"
                              />
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="w-[58px] h-[58px] rounded-full border-2 border-dashed border-amber-300/50 bg-black/65 flex items-center justify-center">
                          <UserPlus className="w-5 h-5 text-amber-200/70" />
                        </div>
                      )}
                    </div>
                    <span className="mt-1 rounded-full bg-black/90 border border-amber-300/55 px-2.5 py-[1px] text-[10.5px] font-extrabold text-white whitespace-nowrap">
                      {isSeated ? seat.name : 'Boş Masa'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* SCENE 8: BROADCAST VIEW WITH TOP-LEFT EN ÇOK OY, TOP-RIGHT BEĞENİ, CODE & 59-58-57 */}
          {scene === 'broadcast' && (
            <div className="w-full space-y-3 animate-soft-pop">
              <div className="grid grid-cols-2 gap-2">
                {/* Top-left EN ÇOK OY */}
                <div className="rounded-xl bg-black/72 border border-amber-300/55 px-2.5 py-2">
                  <div className="flex items-center justify-between border-b border-amber-300/25 pb-0.5 mb-1">
                    <span className="text-[10px] font-extrabold text-amber-300">
                      EN ÇOK OY
                    </span>
                    <Crown className="w-3 h-3 text-amber-300" />
                  </div>
                  <ul className="space-y-0.5">
                    {sortedVotes.map((r, idx) => (
                      <li
                        key={r.id}
                        className={`flex items-center justify-between text-[10.5px] rounded px-1.5 py-[1px] ${
                          idx === 0
                            ? 'bg-amber-400/25 border border-amber-300/80 text-yellow-200 font-extrabold shadow-[0_0_10px_rgba(250,204,21,0.5)]'
                            : 'text-white/90 font-semibold'
                        }`}
                      >
                        <span>{r.name}</span>
                        <span className="tabular-nums">{r.votes}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Top-right BEĞENİ */}
                <div className="rounded-xl bg-black/72 border border-rose-300/55 px-2.5 py-2">
                  <div className="flex items-center justify-between border-b border-rose-300/25 pb-0.5 mb-1">
                    <span className="text-[10px] font-extrabold text-rose-200">
                      BEĞENİ
                    </span>
                    <Heart className="w-3 h-3 text-rose-400 fill-rose-400" />
                  </div>
                  <ul className="space-y-0.5">
                    {sortedLikes.map((r, idx) => (
                      <li
                        key={r.id}
                        className="flex items-center justify-between text-[10.5px] text-white/90 font-semibold px-1 py-[1px]"
                      >
                        <span>
                          {idx + 1}. {r.name}
                        </span>
                        <span className="tabular-nums font-extrabold text-rose-300">
                          ♥{r.likes}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="relative py-8 px-1">
                <div className="oval-gold-rim relative w-full h-[186px] rounded-[999px] p-[9px] shadow-[0_0_46px_rgba(251,191,36,0.45),0_16px_32px_rgba(0,0,0,0.85)]">
                  <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/75 flex items-center justify-center">
                    <div className="flex flex-col items-center rounded-2xl bg-black/58 border border-amber-300/75 px-5 py-2">
                      <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-amber-200/85">
                        Canlı Yayın Kodu
                      </span>
                      <span className="gold-title-glow font-display text-[38px] font-extrabold tracking-[0.16em] leading-none tabular-nums">
                        {DEMO_CODE}
                      </span>
                      <span className="mt-1 rounded-full bg-black/80 border border-amber-300/75 px-3 py-0.5 text-[12px] font-extrabold text-yellow-200 tabular-nums">
                        Süre: {broadcastSec} sn
                      </span>
                    </div>
                  </div>
                </div>

                {DEMO_SEATS.map((seat) => (
                  <div
                    key={seat.id}
                    className={`absolute ${seat.pos} z-20 flex flex-col items-center`}
                  >
                    <div
                      className={`w-[50px] h-[50px] rounded-full p-[2.5px] bg-gradient-to-br ${seat.ring} shadow-lg`}
                    >
                      <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border border-white/75 flex items-center justify-center">
                        <span className="font-display text-[15px] font-extrabold text-amber-200">
                          {seat.name.charAt(0)}
                        </span>
                        {seat.avatar && (
                          <img
                            src={seat.avatar}
                            alt={seat.name}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        )}
                      </div>
                    </div>
                    <span className="mt-0.5 rounded-full bg-black/90 border border-amber-300/50 px-2 py-[1px] text-[9.5px] font-extrabold text-white">
                      {seat.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCENE 9A: 9-8-7 COUNTDOWN */}
          {scene === 'game_countdown' && (
            <div className="w-full py-10 px-2 animate-soft-pop">
              <div className="oval-gold-rim relative w-full h-[210px] rounded-[999px] p-[11px] shadow-[0_0_52px_rgba(251,191,36,0.5),0_18px_36px_rgba(0,0,0,0.85)]">
                <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/75 flex items-center justify-center">
                  {countdownNum === null ? (
                    <span className="gold-title-glow font-display text-[28px] font-extrabold tracking-wide">
                      Oyun başlıyor
                    </span>
                  ) : (
                    <span
                      key={countdownNum}
                      className="gold-title-glow font-display text-[96px] font-extrabold leading-none tabular-nums animate-soft-pop"
                    >
                      {countdownNum}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SCENE 9B: GAME TABLE + DRAW & DISCARD DEMO */}
          {scene === 'game_demo' && (
            <div className="w-full space-y-3 animate-soft-pop">
              <div className="relative rounded-3xl oval-gold-rim p-[7px] shadow-[0_14px_34px_rgba(0,0,0,0.85)]">
                <div className="oval-red-felt rounded-[20px] border border-amber-200/70 p-4 flex flex-col items-center gap-3">
                  {/* Table indicator + Deste + Discard box */}
                  <div className="w-full flex items-center justify-between gap-2">
                    <div className="flex flex-col items-center">
                      <span className="text-[9.5px] font-extrabold text-amber-200/85 mb-1">
                        Gösterge
                      </span>
                      <div className="w-[38px] h-[52px] rounded-md bg-amber-50 border-2 border-amber-300 shadow-md flex flex-col items-center justify-center">
                        <span className="font-display text-[18px] font-extrabold text-rose-600 leading-none">
                          9
                        </span>
                        <span className="mt-1 w-2 h-2 rounded-full bg-rose-500" />
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="text-[9.5px] font-extrabold text-amber-200/85 mb-1">
                        Deste
                      </span>
                      <div className="w-[46px] h-[52px] rounded-md bg-gradient-to-b from-amber-200 to-amber-400 border-2 border-yellow-100 shadow-lg flex items-center justify-center">
                        <span className="font-display text-[18px] font-extrabold text-[#221102] tabular-nums">
                          {deckCount}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="text-[9.5px] font-extrabold text-amber-200/85 mb-1">
                        Atılan Taş
                      </span>
                      <div className="w-[42px] h-[52px] rounded-md border-2 border-dashed border-amber-300/70 bg-black/45 flex items-center justify-center">
                        {discardedTile ? (
                          <div className="w-[36px] h-[46px] rounded bg-amber-50 border border-amber-300 shadow flex flex-col items-center justify-center animate-soft-pop">
                            <span
                              className={`font-display text-[17px] font-extrabold leading-none ${discardedTile.colorClass}`}
                            >
                              {discardedTile.label}
                            </span>
                            <span
                              className={`mt-1 w-2 h-2 rounded-full ${discardedTile.dotColor}`}
                            />
                          </div>
                        ) : (
                          <span className="text-[9px] text-amber-200/60 font-bold">
                            Boş
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {gameActionNote && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-black/70 border border-amber-300/75 px-3 py-1 text-[11.5px] font-extrabold text-yellow-200">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span>{gameActionNote}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Wooden rack preview */}
              <div className="rounded-2xl bg-gradient-to-b from-[#6b3f1d] via-[#4d2c12] to-[#301908] border-2 border-amber-500/70 p-2.5 shadow-[0_10px_24px_rgba(0,0,0,0.85)]">
                <div className="flex items-center justify-center gap-1.5 flex-wrap min-h-[54px]">
                  {rackTiles.map((tile) => (
                    <div
                      key={tile.id}
                      className="w-[34px] h-[48px] rounded-md bg-gradient-to-b from-amber-50 to-amber-100 border border-amber-300 shadow-[0_3px_0_#a16207] flex flex-col items-center justify-center animate-soft-pop"
                    >
                      <span
                        className={`font-display text-[16px] font-extrabold leading-none ${tile.colorClass}`}
                      >
                        {tile.label}
                      </span>
                      <span
                        className={`mt-1 w-2 h-2 rounded-full ${tile.dotColor}`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {completed && (
                <button
                  type="button"
                  onClick={handleRestart}
                  className="w-full min-h-[46px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 text-[#221102] border border-yellow-100 font-display text-[15px] font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-[0_6px_18px_rgba(250,204,21,0.45)] hover:brightness-110 active:scale-[0.98]"
                >
                  <Play className="w-4 h-4 fill-[#221102]" />
                  <span>Tekrar İzle</span>
                </button>
              )}
            </div>
          )}
        </main>

        {/* BOTTOM FOOTER */}
        <footer className="rounded-xl bg-black/75 border border-amber-300/35 px-3 py-2 text-center text-[11px] font-bold text-amber-100/80">
          {completed
            ? 'Tanıtım tamamlandı · İstediğiniz zaman tekrar izleyebilirsiniz.'
            : 'Sesli tanıtım videosu oynatılıyor...'}
        </footer>
      </div>
    </div>
  );
}
