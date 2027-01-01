import { speakTurkishAsync, TURKISH_COUNTDOWN_WORDS } from './audio';

/**
 * Single source of truth for the entire player journey (Steps 1-8).
 * Used identically by BOTH normal player entry and "Oyuncu Gözüyle İzle" (Eye mode),
 * so any copy, voice, or countdown update applies to both automatically.
 */
export const PLAYER_FLOW_COPY = {
  // Step 1: Link screen intro
  linkIntro:
    'Hoş geldin. 1 dakika süreniz var. Ortadaki kodu üstüne basarak kopyalayınız. TikTok canlı yayına geri gidiniz, yorum kısmına yapıştırınız, gönderiniz. Sonra link sayfasına geri dönünüz.',
  copyButtonLabel: 'Kodu Kopyala',

  // Step 2: Code copied
  codeCopiedLabel: 'Kopyalandı',
  codeCopiedVoice:
    'Kod kopyalandı. TikTok canlı yayına geri gidiniz, yorum kısmına yapıştırınız, gönderiniz. Sonra link sayfasına geri dönünüz.',

  // Step 4: Checking code
  checkingCode: 'Kod kontrol ediliyor',
  checkingSubtext: 'TikTok yayın yorumları taranıyor...',

  // Step 5: Verified profile picture tap prompt
  verifiedTapPrompt: 'Kodun doğru. Profil resmine tıkla, masaya otur.',

  // Step 6: Waiting room welcome & arrivals
  waitingWelcome: 'Hoş geldin, bekle birazdan oyun başlayacak',
  waitingSeatJoined: (name: string) => `${name} masaya oturdu`,

  // Step 7: Game starting countdown
  gameStarting: 'Oyun başlıyor',

  // Step 8: Game table started
  gameStarted: 'Yeni oyun başladı',
} as const;

export const FLOW_COUNTDOWN_NUMBERS = [9, 8, 7] as const;

export const FLOW_STEP_DESCRIPTIONS: Record<number, string> = {
  1: `Adım 1: Oyuncu linke girer, kod çıkar · "${PLAYER_FLOW_COPY.linkIntro}"`,
  2: `Adım 2: "${PLAYER_FLOW_COPY.copyButtonLabel}" → "${PLAYER_FLOW_COPY.codeCopiedLabel}"`,
  3: 'Adım 3: TikTok canlı yayına yoruma kodu yazar',
  4: `Adım 4: "${PLAYER_FLOW_COPY.checkingCode}"`,
  5: `Adım 5: "${PLAYER_FLOW_COPY.verifiedTapPrompt}"`,
  6: `Adım 6: Bekleme odası · "${PLAYER_FLOW_COPY.waitingWelcome}"`,
  7: `Adım 7: "${PLAYER_FLOW_COPY.gameStarting}" · ${FLOW_COUNTDOWN_NUMBERS.join(', ')}`,
  8: `Adım 8: Oyun masası · "${PLAYER_FLOW_COPY.gameStarted}"`,
};

export function speakFlowLine(
  text: string,
  options?: {
    interrupt?: boolean;
    mutedDelayMs?: number;
    persistUntilUnlock?: boolean;
  }
): Promise<void> {
  return speakTurkishAsync(text, {
    mutedDelayMs: options?.mutedDelayMs ?? 900,
    interrupt: options?.interrupt,
    persistUntilUnlock: options?.persistUntilUnlock,
  });
}

export function getCountdownWord(num: number): string | undefined {
  return TURKISH_COUNTDOWN_WORDS[num];
}
