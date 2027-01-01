import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Crown, Heart, Sparkles, Timer, Users } from 'lucide-react';
import avatarElif from '../assets/images/avatar_elif_1798725640190.jpg';
import { playChimeSound, playTileClickSound, speakTurkish } from '../utils/audio';
import {
  INITIAL_PLAYERS,
  LIKE_RACE_POOL,
  LikeRaceCandidate,
} from '../utils/okeyLogic';






const voiceQueue: string[] = [];
let voicePlaying = false;
let voiceUnlocked = false;
const playNextVoice = () => {
  if (voicePlaying) return;
  const text = voiceQueue.shift();
  if (!text) return;
  voicePlaying = true;
  let finished = false;
  let started = false;
  const done = () => { if (finished) return; finished = true; voicePlaying = false; playNextVoice(); };
  const speak = () => {
    if (finished || started) return;
    try {
      const synth = window.speechSynthesis;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'tr-TR'; u.rate = 1.0; u.pitch = 1.18;
      const tr = synth.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('tr'));
      const female = tr.find((v) => /female|woman|kadın|filiz|emel|sevim|yelda/i.test(v.name)) || tr[0];
      if (female) u.voice = female;
      u.onstart = () => { started = true; };
      u.onend = done;
      u.onerror = () => { if (!started) window.setTimeout(speak, 1500); else done(); };
      synth.resume();
      synth.speak(u);
      window.setTimeout(() => {
        if (!started && !finished) { try { synth.cancel(); } catch {} window.setTimeout(speak, 300); }
      }, 4000);
    } catch { window.setTimeout(speak, 1500); }
  };
  const unlock = () => { voiceUnlocked = true; speak(); };
  window.addEventListener('pointerdown', unlock);
  if (voiceUnlocked) speak();
  else window.setTimeout(speak, 500);
};
const speakAuto = (text: string) => { voiceQueue.push(text); playNextVoice(); };
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { voiceUnlocked = true; try { window.speechSynthesis?.resume(); } catch {} }, { once: true });
  try { window.speechSynthesis?.getVoices(); } catch {}
}

const CODE_COUNTDOWN_SECONDS = 59;

interface BroadcastScreenProps {
  comments?: { text: string }[];
  keptWinnerName: string | null;
  keptWinnerAvatarUrl?: string | null;
  kickedPlayerNames?: string[];
  onEnterWaiting: () => void;
  onTablePlayersChange?: (
    players: { id: string; seatIndex: number; name: string; avatarUrl?: string }[]
  ) => void;
}

type LikeRaceEntry = LikeRaceCandidate;

interface SelectedCodePlayer {
  id: string;
  name: string;
  code: string;
  avatarUrl?: string;
  ringClass: string;
  positionClass: string;
  confirmed: boolean;
  isChampion?: boolean;
}

const BASE_LIKE_RACE: LikeRaceEntry[] = LIKE_RACE_POOL;
const fallbackAvatar = (name: string) => `https://i.pravatar.cc/80?u=${encodeURIComponent(name)}`;

const INITIAL_SELECTED_FOUR: SelectedCodePlayer[] = [
  {
    id: 'elif',
    name: 'Elif',
    code: '5194',
    avatarUrl: avatarElif,
    ringClass: 'from-sky-300 via-sky-500 to-blue-700',
    positionClass: '-top-[26px] left-1/2 -translate-x-1/2',
    confirmed: false,
  },
  {
    id: 'baran',
    name: 'Baran',
    code: '3628',
    avatarUrl: INITIAL_PLAYERS.baran.avatarUrl,
    ringClass: 'from-pink-300 via-fuchsia-500 to-purple-700',
    positionClass: 'top-1/2 -translate-y-1/2 -left-[2px]',
    confirmed: false,
  },
  {
    id: 'zeynep',
    name: 'Zeynep',
    code: '7041',
    avatarUrl: INITIAL_PLAYERS.zeynep.avatarUrl,
    ringClass: 'from-emerald-300 via-emerald-500 to-green-700',
    positionClass: 'top-1/2 -translate-y-1/2 -right-[2px]',
    confirmed: false,
  },
  {
    id: 'sen',
    name: 'Sen',
    code: '8472',
    avatarUrl: INITIAL_PLAYERS.sen.avatarUrl,
    ringClass: 'from-yellow-200 via-amber-400 to-orange-600',
    positionClass: '-bottom-[28px] left-1/2 -translate-x-1/2',
    confirmed: false,
  },
];

function generateUniqueCode(usedCodes: Set<string>): string {
  for (let i = 0; i < 500; i += 1) {
    const candidate = String(1000 + Math.floor(Math.random() * 9000));
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = String(1000 + ((usedCodes.size * 73) % 9000));
  usedCodes.add(fallback);
  return fallback;
}

function formatLikes(value: number): string {
  return value.toLocaleString('tr-TR');
}

export function BroadcastScreen({
  comments = [],
  keptWinnerName,
  keptWinnerAvatarUrl,
  kickedPlayerNames = [],
  onEnterWaiting,
  onTablePlayersChange,
}: BroadcastScreenProps) {
  const [likeList, setLikeList] = useState<LikeRaceEntry[]>(BASE_LIKE_RACE);
  const [selectedMode, setSelectedMode] = useState(false);
  const [selectedPlayers, setSelectedPlayers] = useState<SelectedCodePlayer[]>(
    INITIAL_SELECTED_FOUR
  );
  const [countdown, setCountdown] = useState(CODE_COUNTDOWN_SECONDS);
  const [raceCountdown, setRaceCountdown] = useState(59);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const likeListRef = useRef(likeList);
  const selectedRef = useRef(selectedPlayers);
  const usedCodesRef = useRef<Set<string>>(
    new Set(INITIAL_SELECTED_FOUR.map((p) => p.code))
  );
  const triedIdsRef = useRef<Set<string>>(
    new Set(INITIAL_SELECTED_FOUR.map((p) => p.id))
  );

  useEffect(() => {
    likeListRef.current = likeList;
  }, [likeList]);

  useEffect(() => {
    selectedRef.current = selectedPlayers;
  }, [selectedPlayers]);

  // Subtle flowing like race increments every 1.4s
  useEffect(() => {
    const interval = window.setInterval(() => {
      setLikeList((prev) => {
        const next = prev.map((entry, idx) => ({
          ...entry,
          likes:
            entry.likes +
            Math.floor(Math.random() * (idx < 4 ? 85 : 60)) +
            12,
        }));
        return next.sort((a, b) => b.likes - a.likes);
      });
    }, 1400);
    return () => window.clearInterval(interval);
  }, []);

  // Replace ALL unconfirmed players at once with next ranked reserve players (5, 6, 7, ...)
  // Each replacement gets a guaranteed unique fresh 4-digit code; old codes are invalidated.
  const replaceUnconfirmedAndReset = useCallback(() => {
    const current = selectedRef.current;
    const unconfirmedIndices = current
      .map((p, idx) => (!p.confirmed ? idx : -1))
      .filter((idx) => idx !== -1);

    if (unconfirmedIndices.length === 0) {
      playChimeSound();
      onEnterWaiting();
      return;
    }

    const updated = [...current];
    const incomingNames: string[] = [];

    unconfirmedIndices.forEach((seatIdx) => {
      const oldPlayer = updated[seatIdx];
      // Find next highest-liked player who hasn't been tried yet
      let replacement = likeListRef.current.find(
        (entry) => !triedIdsRef.current.has(entry.id)
      );

      // If all reserves were cycled through, wrap around keeping confirmed players seated
      if (!replacement) {
        const confirmedBaseIds = new Set(
          updated.filter((p) => p.confirmed).map((p) => p.id.split('-')[0])
        );
        triedIdsRef.current = new Set(confirmedBaseIds);
        replacement =
          likeListRef.current.find(
            (entry) => !triedIdsRef.current.has(entry.id)
          ) ?? likeListRef.current[4];
      }

      triedIdsRef.current.add(replacement.id);
      const newCode = generateUniqueCode(usedCodesRef.current);
      incomingNames.push(replacement.name);

      updated[seatIdx] = {
        ...oldPlayer,
        id: `${replacement.id}-${Date.now()}-${seatIdx}`,
        name: replacement.name,
        code: newCode,
        avatarUrl: replacement.avatarUrl,
        confirmed: false,
      };
    });

    setSelectedPlayers(updated);
    onTablePlayersChange?.(
      updated.map((p, seatIndex) => ({
        id: p.id,
        seatIndex,
        name: p.name,
        avatarUrl: p.avatarUrl,
      }))
    );
    setCountdown(CODE_COUNTDOWN_SECONDS);
    setStatusNote(
      `${incomingNames.join(', ')} geldi (${unconfirmedIndices.length} yeni kod)`
    );
    playChimeSound();
    speakAuto('Elli dokuz saniyeniz var. Profilimden linki tıklayarak çıkan kodu TikTok yayınından yoruma yazınız, yoksa oyuna alınamayacaksınız.');
  }, [onEnterWaiting, onTablePlayersChange]);

  // Continuous nonstop 59-second countdown on the code screen until all 4 are confirmed
  useEffect(() => {
    if (!selectedMode) return;
    const interval = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.setTimeout(() => replaceUnconfirmedAndReset(), 0);
          return CODE_COUNTDOWN_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [selectedMode, replaceUnconfirmedAndReset]);

  const handleSelectTopFour = () => {
    playChimeSound();
    usedCodesRef.current = new Set();
    triedIdsRef.current = new Set();

    let initial: SelectedCodePlayer[];
    if (keptWinnerName) {
      const kickedSet = new Set(kickedPlayerNames);
      const challengersPool = likeListRef.current.filter(
        (entry) => entry.name !== keptWinnerName && !kickedSet.has(entry.name)
      );
      const fallbackPool = likeListRef.current.filter(
        (entry) => entry.name !== keptWinnerName
      );
      const picked: LikeRaceEntry[] = [];
      for (const candidate of [...challengersPool, ...fallbackPool]) {
        if (picked.length >= 3) break;
        if (!picked.some((p) => p.name === candidate.name)) {
          picked.push(candidate);
        }
      }

      let challengerIdx = 0;
      initial = INITIAL_SELECTED_FOUR.map((seat, idx) => {
        if (seat.id === 'sen') {
          triedIdsRef.current.add(seat.id);
          return {
            ...seat,
            name: keptWinnerName,
            code: '',
            avatarUrl:
              keptWinnerAvatarUrl !== undefined
                ? keptWinnerAvatarUrl || undefined
                : INITIAL_PLAYERS.sen.avatarUrl,
            confirmed: true,
            isChampion: true,
          };
        }
        const challenger = picked[challengerIdx];
        challengerIdx += 1;
        if (challenger) triedIdsRef.current.add(challenger.id);
        const code = generateUniqueCode(usedCodesRef.current);
        return {
          ...seat,
          id: challenger ? `${challenger.id}-${Date.now()}-${idx}` : seat.id,
          name: challenger?.name || seat.name,
          code,
          avatarUrl: challenger?.avatarUrl,
          confirmed: false,
          isChampion: false,
        };
      });
    } else {
      usedCodesRef.current = new Set(INITIAL_SELECTED_FOUR.map((p) => p.code));
      triedIdsRef.current = new Set(INITIAL_SELECTED_FOUR.map((p) => p.id));
      initial = INITIAL_SELECTED_FOUR.map((p) => ({
        ...p,
        confirmed: false,
        isChampion: false,
      }));
    }

    setSelectedPlayers(initial);
    onTablePlayersChange?.(
      initial.map((p, seatIndex) => ({
        id: p.id,
        seatIndex,
        name: p.name,
        avatarUrl: p.avatarUrl ?? '',
      }))
    );
    setSelectedMode(true);
    setCountdown(CODE_COUNTDOWN_SECONDS);
    setStatusNote(null);
    speakAuto('Elli dokuz saniyeniz var. Profilimden linki tıklayarak çıkan kodu TikTok yayınından yoruma yazınız, yoksa oyuna alınamayacaksınız.');
  };

  useEffect(() => {
    const unlock = () => { try { window.speechSynthesis?.resume(); } catch {} };
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  useEffect(() => {
    if (selectedMode) return;
    setRaceCountdown(59);
    const interval = window.setInterval(() => {
      setRaceCountdown((prev) => {
        if (prev <= 1) { window.clearInterval(interval); window.setTimeout(() => handleSelectTopFour(), 0); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMode]);

  const oyunBasliyorRef = useRef(false);
  useEffect(() => {
    if (oyunBasliyorRef.current) return;
    oyunBasliyorRef.current = true;
    speakAuto('Oyun başlıyor.');
  }, []);

  const handleToggleConfirmed = (index: number) => {
    playTileClickSound();
    setSelectedPlayers((prev) =>
      prev.map((p, idx) =>
        idx === index && !p.isChampion ? { ...p, confirmed: !p.confirmed } : p
      )
    );
  };

  const handleEveryoneArrived = () => {
    playTileClickSound();
    onEnterWaiting();
  };

  return (
    <section
      aria-label="Yayın Ekranı"
      className="relative flex-1 flex flex-col items-center justify-between px-1.5 pt-1.5 pb-4 select-none animate-soft-pop"
    >
      <div className="absolute left-1 top-16 z-30 w-[128px] rounded-2xl bg-black/35 backdrop-blur-sm border border-white/15 px-2 py-1.5">
        <div className="font-display text-[10px] font-extrabold tracking-wide text-amber-200 mb-1">EN ÇOK OY</div>
        {[...likeList].map((e) => ({ name: e.name, avatarUrl: e.avatarUrl, votes: comments.filter((c) => c.text.toLocaleLowerCase('tr-TR').includes(e.name.split('_')[0].toLocaleLowerCase('tr-TR'))).length })).sort((a, b) => b.votes - a.votes).slice(0, 4).map((e, i) => (
          <div key={e.name} className="flex items-center gap-1 py-[2px] text-[10px] font-bold text-white/90">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-300 text-[#261202] text-[8px] font-extrabold flex items-center justify-center shrink-0">{i + 1}</span>
            {<img src={e.avatarUrl || fallbackAvatar(e.name)} alt={e.name} className="w-4 h-4 rounded-full object-cover shrink-0" />}
            <span className="flex-1 whitespace-nowrap overflow-hidden">{e.name}</span>
            <span className="text-yellow-200 tabular-nums">{e.votes}</span>
          </div>
        ))}
        <div className="mt-1 text-[8.5px] font-bold text-white/60">Oy için yoruma ismi yaz</div>
      </div>

      {/* Top Banner: "Beğeni at, masaya otur!" */}
      <div className="w-full flex flex-col items-center gap-1 shrink-0">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-black/62 backdrop-blur-sm border border-amber-300/75 px-3.5 py-1 shadow-[0_4px_14px_rgba(0,0,0,0.65)]">
          <Heart className="w-3.5 h-3.5 text-rose-400 fill-rose-500 animate-pulse" />
          <span className="font-display text-[13px] font-extrabold text-amber-200 tracking-wide">
            Beğeni at, masaya otur!
          </span>
          <Crown className="w-2.5 h-2.5 text-amber-300 fill-amber-400" />
        </div>

        {/* When Top 4 selected, show prominent continuous 59s countdown */}
        {selectedMode && (
          <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7f0e1c] via-[#a31424] to-[#7f0e1c] border border-amber-300/85 px-3 py-[3px] shadow-[0_0_16px_rgba(250,204,21,0.45)] animate-soft-pop">
            <Timer className="w-3.5 h-3.5 text-yellow-200" />
            <span className="font-display text-[12px] font-extrabold text-white tabular-nums">
              Kodunu yoruma yaz: {countdown} sn
            </span>
          </div>
        )}
      </div>

      {/* SAME FULL-WIDTH RED OVAL TABLE WITH GOLD RIM & PEDESTAL */}
      <div
        className={`relative w-full pb-10 shrink-0 ${
          'my-auto pt-7'
        }`}
      >
        {/* Pedestal floor reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[4px] left-1/2 -translate-x-1/2 w-[72%] h-[28px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(251,191,36,0.34)_0%,transparent_72%)] blur-[3px] z-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[22px] left-1/2 -translate-x-1/2 w-[88%] h-[34px] rounded-b-[999px] bg-gradient-to-b from-[#7a4e09] via-[#3a2104] to-[#120801] border-x-2 border-b-2 border-amber-400/75 shadow-[0_14px_26px_rgba(0,0,0,0.86)] z-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[10px] left-1/2 -translate-x-1/2 w-[42%] h-[18px] rounded-b-xl bg-gradient-to-b from-[#553306] via-[#261402] to-[#0f0701] border-x border-b border-amber-400/60 z-0"
        />

        <div className="oval-gold-rim relative z-10 w-full h-[184px] sm:h-[196px] rounded-[999px] p-[10px]">
          <div className="oval-red-felt relative w-full h-full rounded-[999px] border border-amber-200/70 flex flex-col items-center justify-center px-10 overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[6px] rounded-[999px] border border-amber-300/48"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[10px] rounded-[999px] border border-dashed border-amber-200/26"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_40%_at_50%_18%,rgba(255,232,216,0.22),transparent_68%)]"
            />

            {!selectedMode ? (
              <div className="relative z-10 text-center">
                <Sparkles className="w-5 h-5 text-amber-300 mx-auto mb-1 drop-shadow-[0_0_8px_rgba(250,204,21,0.85)]" />
                <p className="gold-title-glow font-display text-[15px] sm:text-[17px] font-extrabold leading-tight">
                  İlk 4e gir, masaya otur!
                </p>
                {keptWinnerName && (
                  <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-black/60 border border-amber-300/75 px-2.5 py-[2px] text-[10.5px] font-bold text-amber-200">
                    <Crown className="w-3 h-3 text-amber-300 fill-amber-400" />
                    <span>{keptWinnerName} yerini korudu</span>
                  </p>
                )}
              </div>
            ) : (
              <div className="relative z-10 text-center">
                <p className="font-display text-[10.5px] font-extrabold tracking-widest uppercase text-amber-200/90">
                  {statusNote ? 'Yeni Oyuncu Seçildi' : 'İlk 4 Seçildi'}
                </p>
                <p className="gold-title-glow font-display text-[36px] font-extrabold leading-none tabular-nums mt-0.5">
                  {countdown}
                </p>
                {statusNote && (
                  <p className="mt-1 text-[9.5px] font-bold text-yellow-200 leading-tight max-w-[175px]">
                    {statusNote}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Before selection: if a winner kept their seat, show ONLY the winner seated & 3 empty seats */}
        {!selectedMode && keptWinnerName && (
          <>
            <div className="absolute -bottom-[24px] left-1/2 -translate-x-1/2 z-30 flex flex-col items-center">
              <Crown className="w-4 h-4 text-amber-300 fill-amber-400 -mb-1 z-30" />
              <div className="w-[56px] h-[56px] rounded-full p-[3px] bg-gradient-to-br from-yellow-200 via-amber-400 to-orange-600 shadow-[0_0_24px_rgba(251,191,36,0.9)]">
                <div className="relative w-full h-full rounded-full overflow-hidden bg-[#2b1242] border border-white/60 flex items-center justify-center">
                  <span className="font-display text-[20px] font-extrabold text-amber-200 select-none">
                    {keptWinnerName.charAt(0).toUpperCase()}
                  </span>
                  {keptWinnerAvatarUrl && (
                    <img
                      src={keptWinnerAvatarUrl}
                      alt={keptWinnerName}
                      loading="eager"
                      className="absolute inset-0 w-full h-full object-cover object-center block"
                    />
                  )}
                </div>
              </div>
              <span className="mt-0.5 rounded-full bg-black/90 border border-amber-300 px-2.5 py-[1px] text-[10px] font-extrabold text-amber-200 whitespace-nowrap">
                {keptWinnerName} · Şampiyon
              </span>
            </div>
            {[
              '-top-[18px] left-1/2 -translate-x-1/2',
              'top-1/2 -translate-y-1/2 left-[2px]',
              'top-1/2 -translate-y-1/2 right-[2px]',
            ].map((pos, i) => (
              <div
                key={i}
                className={`absolute ${pos} z-20 flex flex-col items-center`}
              >
                <div className="w-[46px] h-[46px] rounded-full border-2 border-dashed border-amber-300/60 bg-black/55 flex items-center justify-center">
                  <Users className="w-4 h-4 text-amber-200/70" />
                </div>
                <span className="mt-0.5 rounded-full bg-black/78 border border-white/20 px-2 py-[1px] text-[9px] font-bold text-white/75">
                  Boş
                </span>
              </div>
            ))}
          </>
        )}

        {/* After "{typeof window!=='undefined' && new URLSearchParams(window.location.search).has('test') ? 'Test: İlk 4 Seç' : 'İlk 4 Seç'}": 4 player portraits, names & 4-digit codes around the table */}
        {!selectedMode && !keptWinnerName &&
          INITIAL_SELECTED_FOUR.map((player) => (
            <div key={player.id} className={`absolute ${player.positionClass} z-40 flex flex-col items-center`}>
              <div className={`w-[50px] h-[50px] rounded-full p-[2.5px] bg-gradient-to-br ${player.ringClass} shadow-[0_0_18px_rgba(250,204,21,0.55)]`}>
                <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 border border-white/60">
                  <img src={player.avatarUrl || fallbackAvatar(player.name)} alt={player.name} loading="eager" className="w-full h-full object-cover object-center block" />
                </div>
              </div>
              <span className="mt-0.5 px-2 py-[1px] rounded-full bg-black/70 border border-amber-300/60 text-[10px] font-extrabold text-amber-100 whitespace-nowrap">{player.name}</span>
            </div>
          ))}

        {selectedMode &&
          selectedPlayers.map((player, index) => (
            <button
              key={player.id}
              type="button"
              onClick={() => handleToggleConfirmed(index)}
              aria-label={`${player.name} kod onay`}
              className={`absolute ${player.positionClass} z-40 flex flex-col items-center animate-soft-pop cursor-pointer focus:outline-none`}
            >
              <div className="relative">
                <div
                  className={`w-[50px] h-[50px] rounded-full p-[2.5px] bg-gradient-to-br ${player.ringClass} ${
                    player.confirmed
                      ? 'shadow-[0_0_20px_rgba(74,222,128,0.9)]'
                      : 'shadow-[0_0_18px_rgba(250,204,21,0.55)]'
                  }`}
                >
                  <div className="w-full h-full rounded-full overflow-hidden bg-zinc-900 border border-white/60 flex items-center justify-center">
                    {player.avatarUrl ? (
                      <img
                        src={player.avatarUrl}
                        alt={player.name}
                        loading="eager"
                        className="w-full h-full object-cover object-center block"
                      />
                    ) : (
                      <span className="font-display text-[20px] font-extrabold text-amber-200">
                        {player.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>
                {player.confirmed && (
                  <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-500 border border-white flex items-center justify-center shadow">
                    <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />
                  </span>
                )}
              </div>
              <div
                className={`mt-0.5 rounded-lg border px-2 py-[1px] text-center shadow-[0_3px_10px_rgba(0,0,0,0.75)] ${
                  player.confirmed
                    ? 'bg-emerald-950/95 border-emerald-300'
                    : 'bg-[#6e0916]/95 border-amber-300'
                }`}
              >
                <div className="text-[9px] font-extrabold text-white leading-tight whitespace-nowrap">
                  {player.name}
                </div>
                {player.isChampion ? (
                  <div className="font-display text-[9px] font-extrabold text-amber-200 leading-none tracking-wide">
                    Şampiyon
                  </div>
                ) : (
                  <div className="font-display text-[11px] font-extrabold text-yellow-200 leading-none tracking-widest tabular-nums">
                    {player.code}
                  </div>
                )}
              </div>
            </button>
          ))}
      </div>

      {/* Flowing Like Race Box — Top 4 glow in gold */}
      <div className="absolute right-1 top-16 z-30 w-[116px] rounded-xl bg-black/45 backdrop-blur-md border border-amber-400/55 px-1 py-1 shadow-[0_10px_24px_rgba(0,0,0,0.65)]">
        <div className="flex items-center justify-between mb-1.5">
          <span className="inline-flex items-center gap-1 font-display text-[9px] font-extrabold text-amber-200">
            <Crown className="w-2.5 h-2.5 text-amber-300 fill-amber-400" />
            <span>Beğeni Yarışı</span>
          </span>
          <span className="text-[8px] font-bold text-rose-300">{'CANLI'}</span>
        </div>
        <div className="grid grid-cols-1 gap-0.5">
          {likeList.slice(0, 6).map((entry, idx) => {
            const isTopFour = idx < 4;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-0.5 rounded-md px-1 py-0.5 text-[8.5px] transition-all ${
                  isTopFour
                    ? 'bg-gradient-to-r from-amber-500/28 via-yellow-400/22 to-amber-500/18 border border-amber-300/80 shadow-[0_0_12px_rgba(251,191,36,0.28)]'
                    : 'bg-white/6 border border-white/12'
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-full text-[7px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                      isTopFour
                        ? 'bg-amber-300 text-[#261202]'
                        : 'bg-white/18 text-white/85'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  {<img src={entry.avatarUrl || fallbackAvatar(entry.name)} alt={entry.name} className="w-4 h-4 rounded-full object-cover border border-amber-200/80 shrink-0" />}
                  <span
                    className={`font-bold whitespace-nowrap ${
                      isTopFour ? 'text-amber-100' : 'text-white/85'
                    }`}
                  >
                    {entry.name}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-0.5 tabular-nums font-extrabold shrink-0 ${
                    isTopFour ? 'text-yellow-200' : 'text-rose-200/80'
                  }`}
                >
                  <Heart className="w-2 h-2 fill-current" />
                  {formatLikes(entry.likes)}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {(typeof window!=='undefined' && new URLSearchParams(window.location.search).has('test')) && (
      <div className="w-full flex items-center gap-2 pt-2 shrink-0">
        {!selectedMode ? (
          <button
            type="button"
            onClick={handleSelectTopFour}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 hover:brightness-110 active:scale-[0.98] text-[#221102] border border-yellow-100 font-display text-[14.5px] font-extrabold tracking-wide shadow-[0_6px_18px_rgba(250,204,21,0.45),0_3px_0_#925e04] cursor-pointer transition-all"
          >
            {typeof window!=='undefined' && new URLSearchParams(window.location.search).has('test') ? 'Test: İlk 4 Seç' : 'İlk 4 Seç'}
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleSelectTopFour}
              className="shrink-0 min-h-[46px] px-3 rounded-xl bg-black/62 hover:bg-black/80 active:scale-[0.98] border border-amber-300/75 text-amber-200 font-display text-[12px] font-extrabold cursor-pointer transition-all whitespace-nowrap"
            >
              Tekrar Seç
            </button>
            <button
              type="button"
              onClick={handleEveryoneArrived}
              className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-500 hover:brightness-110 active:scale-[0.98] text-[#221102] border border-yellow-100 font-display text-[14.5px] font-extrabold tracking-wide shadow-[0_6px_18px_rgba(250,204,21,0.45),0_3px_0_#925e04] cursor-pointer transition-all"
            >
              Test: Herkes Geldi
            </button>
          </>
        )}
      </div>
      )}
    </section>
  );
}
