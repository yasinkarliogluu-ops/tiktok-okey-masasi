export type TabId = 'yayin' | 'link' | 'bekleme' | 'oyun' | 'ayarlar';

export interface AdminSettings {
  codeDurationSeconds: number;
  countdownSeconds: number;
  selectedPlayerCount: number;
  voiceEnabled: boolean;
  likeRankingEnabled: boolean;
}

export type TileColor = 'red' | 'blue' | 'black' | 'orange';

export type PlayerId = 'sen' | 'baran' | 'karsi' | 'zeynep';

export interface Tile {
  id: string;
  color: TileColor;
  value: number; // 1..13
  isOkey?: boolean;
  isFakeOkey?: boolean;
}

export interface PlayerInfo {
  id: PlayerId;
  name: string;
  initial: string;
  avatarUrl: string;
  level: number;
  tileCount: number;
  ringColor: 'purple' | 'blue' | 'gold' | 'green';
}

export interface DiscardBoxMap {
  topLeft: Tile | null; // Kral_Okey -> Zeynep
  topRight: Tile | null; // Baran_07 -> Kral_Okey
  bottomLeft: Tile | null; // Zeynep -> Sen (parlar!)
  bottomRight: Tile | null; // Sen -> Baran_07 (benim kutum)
}

export interface LiveComment {
  id: string;
  author: string;
  text: string;
}

export interface VoteEntry {
  id: string;
  name: string;
  votes: number;
}
