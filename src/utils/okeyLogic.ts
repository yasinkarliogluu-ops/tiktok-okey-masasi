import avatarBaran from '../assets/images/avatar_baran_1798695996134.jpg';
import avatarElif from '../assets/images/avatar_elif_1798725640190.jpg';
import avatarSen from '../assets/images/avatar_sen_1798695998027.jpg';
import avatarZeynep from '../assets/images/avatar_zeynep_1798695996661.jpg';
import okeyDeckCardImg from '../assets/images/okey_deck_card_1798695997335.jpg';
import { DiscardBoxMap, LiveComment, PlayerId, PlayerInfo, Tile, TileColor } from '../types/okey';

export const OKEY_DECK_CARD_IMG = okeyDeckCardImg;

// Authentic 4 colors of Turkish Okey: Kırmızı, Mavi, Siyah, Turuncu
export const TILE_COLORS: TileColor[] = ['red', 'blue', 'black', 'orange'];

export const COLOR_LABELS_TR: Record<TileColor, string> = {
  red: 'Kırmızı',
  blue: 'Mavi',
  black: 'Siyah',
  orange: 'Turuncu',
};

// High-contrast typography on dark rack tiles; black uses crisp silver-white numeral + ringed pure-black dot
export const BLACK_TILE_TEXT_CLASS: Record<TileColor, string> = {
  red: 'text-[#ff3b4f]',
  blue: 'text-[#39a8ff]',
  black: 'text-[#e2e8f0]',
  orange: 'text-[#ff9b26]',
};

export const BLACK_TILE_DOT_CLASS: Record<TileColor, string> = {
  red: 'bg-[#ff3b4f]',
  blue: 'bg-[#39a8ff]',
  black: 'bg-[#09090b] ring-[1.5px] ring-white/85',
  orange: 'bg-[#ff9b26]',
};

export const CREAM_TILE_TEXT_CLASS: Record<TileColor, string> = {
  red: 'text-[#c8102e]',
  blue: 'text-[#155eef]',
  black: 'text-[#111827]',
  orange: 'text-[#ea580c]',
};

export const CREAM_TILE_DOT_CLASS: Record<TileColor, string> = {
  red: 'bg-[#c8102e]',
  blue: 'bg-[#155eef]',
  black: 'bg-[#111827]',
  orange: 'bg-[#ea580c]',
};

export const INITIAL_PLAYERS: Record<PlayerId, PlayerInfo> = {
  zeynep: {
    id: 'zeynep',
    name: 'Zeynep',
    initial: 'Z',
    avatarUrl: avatarZeynep,
    level: 38,
    tileCount: 14,
    ringColor: 'purple',
  },
  baran: {
    id: 'baran',
    name: 'Baran',
    initial: 'B',
    avatarUrl: avatarBaran,
    level: 51,
    tileCount: 14,
    ringColor: 'blue',
  },
  karsi: {
    id: 'karsi',
    name: 'Elif',
    initial: 'E',
    avatarUrl: avatarElif,
    level: 42,
    tileCount: 14,
    ringColor: 'gold',
  },
  sen: {
    id: 'sen',
    name: 'Sen',
    initial: 'S',
    avatarUrl: avatarSen,
    level: 47,
    tileCount: 15,
    ringColor: 'green',
  },
};

// Exact counter-clockwise turn cycle: Zeynep -> Sen -> Baran_07 -> Kral_Okey -> Zeynep
export const TURN_ORDER: PlayerId[] = ['zeynep', 'sen', 'baran', 'karsi'];

export interface LikeRaceCandidate {
  id: string;
  name: string;
  likes: number;
  avatarUrl?: string;
}

export const LIKE_RACE_POOL: LikeRaceCandidate[] = [
  { id: 'sen', name: 'Sen', likes: 12480, avatarUrl: avatarSen },
  { id: 'elif', name: 'Elif', likes: 10920, avatarUrl: avatarElif },
  { id: 'baran', name: 'Baran', likes: 9640, avatarUrl: avatarBaran },
  { id: 'zeynep', name: 'Zeynep', likes: 8810, avatarUrl: avatarZeynep },
  { id: 'mert', name: 'Mert_34', likes: 6250 },
  { id: 'selin', name: 'Selin_', likes: 5410 },
  { id: 'emre', name: 'Emre_06', likes: 4180 },
  { id: 'derya', name: 'Derya_35', likes: 3820 },
  { id: 'ozan', name: 'Ozan_07', likes: 3410 },
  { id: 'hazal', name: 'Hazal_', likes: 2990 },
  { id: 'burak', name: 'Burak_34', likes: 2640 },
  { id: 'ayse', name: 'Ayse_k', likes: 2310 },
];

export function getNextTurnPlayer(current: PlayerId): PlayerId {
  const idx = TURN_ORDER.indexOf(current);
  return TURN_ORDER[(idx + 1) % TURN_ORDER.length];
}

export const INITIAL_COMMENTS: LiveComment[] = [
  { id: 'c1', author: 'Elif', text: '12,4 B beğeni 🔥' },
  { id: 'c2', author: 'Mert', text: 'Harika masa!' },
  { id: 'c3', author: 'Selin', text: 'Sen kazanırsın!' },
  { id: 'c4', author: 'caner34', text: 'Zeynep iyi oynuyor' },
  { id: 'c5', author: 'derya_', text: 'Çok şık masa 😍' },
];

export const AMBIENT_COMMENTS: { author: string; text: string }[] = [
  { author: 'emre_ist', text: 'Baran_07 dikkat 😄' },
  { author: 'hazal.s', text: 'Taşlar çok net görünüyor' },
  { author: 'tuncay_', text: 'Hadi okey gelsin!' },
  { author: 'ece_n', text: 'Süper canlı yayın 👏' },
  { author: 'ozan07', text: 'Zeynep ne attı?' },
  { author: 'melis_k', text: 'Avizeler efsane ✨' },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface OkeySpec {
  color: TileColor;
  value: number; // 1..13
}

export function getOkeyFromIndicator(indicator: Tile): OkeySpec {
  const nextValue = indicator.value >= 13 ? 1 : indicator.value + 1;
  return {
    color: indicator.color,
    value: nextValue,
  };
}

export function isOkeyTile(tile: Tile | null | undefined): boolean {
  return Boolean(tile?.isOkey);
}

export function isFakeOkeyTile(tile: Tile | null | undefined): boolean {
  return Boolean(tile?.isFakeOkey);
}

export function isSameFaceAsIndicator(
  tile: Tile | null | undefined,
  indicator: Tile
): boolean {
  if (!tile || tile.isOkey || tile.isFakeOkey) return false;
  return tile.color === indicator.color && tile.value === indicator.value;
}

// Effective face helper:
// - Real Okey (isOkey): true wildcard for ANY color and ANY number (returns null)
// - Sahte Okey (isFakeOkey): strictly represents the Okey NUMBER (okeySpec.value), never any other number
// - Normal tile: fixed color and number
function getTileKind(
  tile: Tile
): 'okey' | 'fake' | 'normal' {
  if (tile.isOkey) return 'okey';
  if (tile.isFakeOkey) return 'fake';
  return 'normal';
}

export function matchesTileOrOkey(
  tile: Tile | null | undefined,
  targetColor: TileColor,
  targetValue: number,
  okeySpec?: OkeySpec
): boolean {
  if (!tile) return false;
  if (tile.isOkey) return true;
  if (tile.isFakeOkey && okeySpec) {
    // Sahte okey substitutes ONLY for the Okey number (e.g. if indicator is 7, only 8)
    return targetValue === okeySpec.value;
  }
  return tile.color === targetColor && tile.value === targetValue;
}

const COLOR_IDX: Record<TileColor, number> = {
  red: 0,
  blue: 1,
  black: 2,
  orange: 3,
};
const NUM_COLORS = 4;

// Check if a small contiguous group of tiles on the rack is a valid Turkish Okey meld (Set or Run).
// - Real Okey (isOkey) acts as a wildcard for any tile.
// - Sahte Okey (isFakeOkey) acts ONLY as the Okey number (okeySpec.value), never any other number.
export function isValidMeldGroup(tiles: Tile[], okeySpec: OkeySpec): boolean {
  if (tiles.length < 3 || tiles.length > 13) return false;

  const normalFaces: { color: TileColor; value: number }[] = [];
  let fakeCount = 0;
  let wilds = 0;

  for (const t of tiles) {
    const kind = getTileKind(t);
    if (kind === 'okey') {
      wilds += 1;
    } else if (kind === 'fake') {
      fakeCount += 1;
    } else {
      normalFaces.push({ color: t.color, value: t.value });
    }
  }

  // If no normal tiles at all: only valid if every fake okey shares okeySpec.value in a set (<=4 tiles)
  if (normalFaces.length === 0) {
    if (fakeCount === 0) return true;
    return tiles.length <= NUM_COLORS;
  }

  // 1. Check SET (same number, 3 or 4 distinct colors)
  if (tiles.length <= NUM_COLORS) {
    const targetVal = normalFaces[0].value;
    const seenColors = new Set<TileColor>();
    let setOk = true;
    for (const f of normalFaces) {
      if (f.value !== targetVal || seenColors.has(f.color)) {
        setOk = false;
        break;
      }
      seenColors.add(f.color);
    }
    // Sahte okey may ONLY sit in a set of value === okeySpec.value
    if (fakeCount > 0 && targetVal !== okeySpec.value) {
      setOk = false;
    }
    if (setOk && seenColors.size + fakeCount <= NUM_COLORS) {
      return true;
    }
  }

  // 2. Check RUN (same color, consecutive numbers in either ascending or descending order)
  const targetColor = normalFaces[0].color;
  if (!normalFaces.every((f) => f.color === targetColor)) return false;

  const matchesRunSlot = (tile: Tile, expectedValue: number): boolean => {
    const kind = getTileKind(tile);
    if (kind === 'okey') return true; // real Okey fits anywhere
    if (kind === 'fake') return expectedValue === okeySpec.value; // Sahte Okey ONLY fits okeySpec.value!
    return tile.value === expectedValue;
  };

  // Ordered run check (ascending or descending, edge wrap 12-13-1 allowed)
  const checkDirection = (dir: 1 | -1): boolean => {
    const n = tiles.length;
    for (let startVal = 1; startVal <= 13; startVal += 1) {
      let ok = true;
      for (let i = 0; i < n; i += 1) {
        const raw = startVal + i * dir;
        let expected: number;
        if (dir === 1) {
          if (raw === 14) {
            if (i !== n - 1) {
              ok = false;
              break;
            }
            expected = 1;
          } else if (raw > 14) {
            ok = false;
            break;
          } else {
            expected = raw;
          }
        } else {
          if (raw === 0) {
            if (i !== 0) {
              ok = false;
              break;
            }
            expected = 1;
          } else if (raw < 0) {
            ok = false;
            break;
          } else {
            expected = raw;
          }
        }

        if (!matchesRunSlot(tiles[i], expected)) {
          ok = false;
          break;
        }
      }
      if (ok) return true;
    }
    return false;
  };

  if (checkDirection(1) || checkDirection(-1)) return true;

  // Unordered contiguous run check (e.g. player drops 5, 4, 6 side by side)
  // Every non-wildcard tile (normal + fake okey with locked value = okeySpec.value) must have a unique value in seq
  if (fakeCount > 1) return false; // a single-color run cannot contain two tiles with the same value okeySpec.value
  const valueSet = new Set<number>();
  for (const f of normalFaces) {
    if (valueSet.has(f.value)) return false;
    valueSet.add(f.value);
  }
  if (fakeCount === 1) {
    if (valueSet.has(okeySpec.value)) return false;
    valueSet.add(okeySpec.value);
  }

  for (let startVal = 1; startVal <= 13; startVal += 1) {
    const maxEnd = Math.min(14, startVal + tiles.length - 1);
    if (maxEnd - startVal + 1 !== tiles.length) continue;
    const seq: number[] = [];
    for (let k = 0; k < tiles.length; k += 1) {
      const v = startVal + k;
      seq.push(v === 14 ? 1 : v);
    }
    const seqSet = new Set(seq);
    if (seqSet.size !== seq.length) continue;
    let allPresent = true;
    for (const v of valueSet) {
      if (!seqSet.has(v)) {
        allPresent = false;
        break;
      }
    }
    if (allPresent && seq.length - valueSet.size <= wilds) {
      return true;
    }
  }

  return false;
}

export interface RackMeldInfo {
  groupId: number;
  start: boolean;
  end: boolean;
}

// Finds contiguous valid melds in each of the 3 rack rows (8 slots per row) so players
// immediately see their sets and runs light up when arranged side-by-side.
export function detectRackMeldHighlights(
  slots: (Tile | null)[],
  okeySpec: OkeySpec
): (RackMeldInfo | null)[] {
  const result: (RackMeldInfo | null)[] = Array(24).fill(null);
  let nextGroupId = 1;

  for (let row = 0; row < 3; row += 1) {
    const rowStart = row * 8;
    let col = 0;

    while (col < 8) {
      if (!slots[rowStart + col]) {
        col += 1;
        continue;
      }
      // Find contiguous run of occupied slots
      let segEnd = col;
      while (segEnd < 8 && slots[rowStart + segEnd]) {
        segEnd += 1;
      }
      const segLen = segEnd - col;

      if (segLen >= 3) {
        // Partition segment greedily into longest valid non-overlapping melds
        let pos = col;
        while (pos <= segEnd - 3) {
          let bestLen = 0;
          for (let len = segEnd - pos; len >= 3; len -= 1) {
            const slice = slots
              .slice(rowStart + pos, rowStart + pos + len)
              .filter((t): t is Tile => Boolean(t));
            if (isValidMeldGroup(slice, okeySpec)) {
              bestLen = len;
              break;
            }
          }
          if (bestLen >= 3) {
            const gid = nextGroupId++;
            for (let k = 0; k < bestLen; k += 1) {
              result[rowStart + pos + k] = {
                groupId: gid,
                start: k === 0,
                end: k === bestLen - 1,
              };
            }
            pos += bestLen;
          } else {
            pos += 1;
          }
        }
      }

      col = segEnd;
    }
  }

  return result;
}

// Checks whether a 14-tile hand wins either by 7 pairs or by partitioning into valid runs/sets.
// - Real Okey tiles act as full wildcards (any color, any number).
// - Sahte Okey tiles act STRICTLY as the Okey number (okeySpec.value) and NEVER as any other number.
export function isWinningHand(tiles: Tile[], okeySpec: OkeySpec): boolean {
  if (tiles.length !== 14) return false;

  let wildcards = 0;
  let fakeOkeyCount = 0;
  // counts[colorIdx][value] where value is 1..13 across 4 colors
  const baseCounts: number[][] = Array.from({ length: NUM_COLORS }, () =>
    Array(14).fill(0)
  );

  for (const tile of tiles) {
    if (tile.isOkey) {
      wildcards += 1;
    } else if (tile.isFakeOkey) {
      fakeOkeyCount += 1;
    } else {
      baseCounts[COLOR_IDX[tile.color]][tile.value] += 1;
    }
  }

  const checkWithCounts = (counts: number[][]): boolean => {
    // 1. Check 7 pairs win (Çift Bitme)
    {
      let unpaired = 0;
      for (let c = 0; c < NUM_COLORS; c += 1) {
        for (let v = 1; v <= 13; v += 1) {
          unpaired += counts[c][v] % 2;
        }
      }
      if (unpaired <= wildcards && (wildcards - unpaired) % 2 === 0) {
        return true;
      }
    }

    // 2. Check standard sets (3..4 distinct colors) & runs (3..13 consecutive same color)
    let visited = 0;
    const MAX_VISITS = 40000;

    const canPartition = (wildsLeft: number): boolean => {
      visited += 1;
      if (visited > MAX_VISITS) return false;

      let firstC = -1;
      let firstV = -1;
      outer: for (let c = 0; c < NUM_COLORS; c += 1) {
        for (let v = 1; v <= 13; v += 1) {
          if (counts[c][v] > 0) {
            firstC = c;
            firstV = v;
            break outer;
          }
        }
      }

      if (firstC === -1) {
        return wildsLeft >= 0;
      }

      // 4-color set
      const availableOtherColors: number[] = [];
      for (let c = 0; c < NUM_COLORS; c += 1) {
        if (c !== firstC && counts[c][firstV] > 0) {
          availableOtherColors.push(c);
        }
      }
      if (availableOtherColors.length === 3) {
        counts[firstC][firstV] -= 1;
        for (const c of availableOtherColors) counts[c][firstV] -= 1;
        const ok = canPartition(wildsLeft);
        counts[firstC][firstV] += 1;
        for (const c of availableOtherColors) counts[c][firstV] += 1;
        if (ok) return true;
      }

      // 3-color set combinations
      for (let i = 0; i < NUM_COLORS; i += 1) {
        if (i === firstC) continue;
        for (let j = i + 1; j < NUM_COLORS; j += 1) {
          if (j === firstC) continue;
          let missing = 0;
          const used: number[] = [firstC];
          if (counts[i][firstV] > 0) used.push(i);
          else missing += 1;
          if (counts[j][firstV] > 0) used.push(j);
          else missing += 1;

          if (missing <= wildsLeft) {
            for (const c of used) counts[c][firstV] -= 1;
            const ok = canPartition(wildsLeft - missing);
            for (const c of used) counts[c][firstV] += 1;
            if (ok) return true;
          }
        }
      }

      // Runs of length 3..13 in color firstC containing firstV (allowing 12-13-1 wrap only at end)
      const maxShift = Math.min(2, wildsLeft);
      for (let shift = 0; shift <= maxShift; shift += 1) {
        const startV = firstV - shift;
        if (startV < 1) continue;

        const maxLen = Math.min(14 - startV + 1, 13);
        for (let len = 3; len <= maxLen; len += 1) {
          if (firstV < startV || firstV >= startV + len) continue;
          const values: number[] = [];
          let validWrap = true;
          for (let k = 0; k < len; k += 1) {
            const val = startV + k;
            if (val === 14) {
              if (k !== len - 1) {
                validWrap = false;
                break;
              }
              values.push(1);
            } else {
              values.push(val);
            }
          }
          if (!validWrap) continue;

          let missing = 0;
          const taken: number[] = [];
          for (const val of values) {
            if (counts[firstC][val] > 0) {
              counts[firstC][val] -= 1;
              taken.push(val);
            } else {
              missing += 1;
            }
          }

          if (missing <= wildsLeft && canPartition(wildsLeft - missing)) {
            for (const val of taken) counts[firstC][val] += 1;
            return true;
          }

          for (const val of taken) counts[firstC][val] += 1;
        }
      }

      return false;
    };

    return canPartition(wildcards);
  };

  // Enumerate all color assignments for the 0, 1, or 2 sahte okeys STRICTLY at value === okeySpec.value
  const tryFakeAssignments = (left: number, startColor: number): boolean => {
    if (left === 0) {
      return checkWithCounts(baseCounts);
    }
    for (let c = startColor; c < NUM_COLORS; c += 1) {
      baseCounts[c][okeySpec.value] += 1;
      const ok = tryFakeAssignments(left - 1, c);
      baseCounts[c][okeySpec.value] -= 1;
      if (ok) return true;
    }
    return false;
  };

  return tryFakeAssignments(fakeOkeyCount, 0);
}

export type BotId = 'zeynep' | 'baran' | 'karsi';

export interface InitialGameData {
  indicatorTile: Tile;
  okeySpec: OkeySpec;
  drawPreviewTile: Tile;
  deck: Tile[]; // EXACTLY 48 tiles remaining after dealing 15 + 14 + 14 + 14 + 1 indicator
  rackSlots: (Tile | null)[]; // 15 tiles dealt to Sen (starting player)
  botHands: Record<BotId, Tile[]>; // 14 real tiles each
  discards: DiscardBoxMap;
}

export function createInitialGameData(): InitialGameData {
  let seq = 1;
  const standardPool: Tile[] = [];

  // 4 colors * 2 copies * 13 values = 104 standard tiles
  for (const color of TILE_COLORS) {
    for (let copy = 0; copy < 2; copy += 1) {
      for (let value = 1; value <= 13; value += 1) {
        standardPool.push({
          id: `t-${seq++}`,
          color,
          value,
          isOkey: false,
          isFakeOkey: false,
        });
      }
    }
  }

  // 1. Shuffle 104 standard tiles and open 1 random indicator tile (1..13, red/blue/black/orange)
  const shuffledStandard = shuffle(standardPool);
  const indicatorTile = shuffledStandard.pop()!;

  // 2. Determine real Okey rule: same color, indicator + 1 (13 -> 1)
  const okeySpec = getOkeyFromIndicator(indicatorTile);

  // 3. Mark the 2 real Okey tiles matching okeySpec inside the remaining 103 standard tiles
  for (const tile of shuffledStandard) {
    if (tile.color === okeySpec.color && tile.value === okeySpec.value) {
      tile.isOkey = true;
    }
  }

  // 4. Add the 2 Sahte Okey tiles (103 + 2 = 105 tiles left to distribute/stack)
  const fakeOkeys: Tile[] = [
    {
      id: 'sahte-okey-1',
      color: okeySpec.color,
      value: okeySpec.value,
      isOkey: false,
      isFakeOkey: true,
    },
    {
      id: 'sahte-okey-2',
      color: okeySpec.color,
      value: okeySpec.value,
      isOkey: false,
      isFakeOkey: true,
    },
  ];

  const remaining105 = shuffle([...shuffledStandard, ...fakeOkeys]);

  // 5. Deal EXACT Turkish Okey counts:
  //    Starting player (Sen): 15 tiles
  //    Other 3 players (Zeynep, Baran, Kral_Okey): 14 tiles each
  //    Center deck: 105 - 15 - 14 - 14 - 14 = 48 tiles!
  const senHand = remaining105.splice(0, 15);
  const zeynepHand = remaining105.splice(0, 14);
  const baranHand = remaining105.splice(0, 14);
  const karsiHand = remaining105.splice(0, 14);
  const deck = remaining105; // length === 48

  const colorOrder: Record<TileColor, number> = {
    red: 0,
    blue: 1,
    black: 2,
    orange: 3,
  };
  senHand.sort((a, b) => {
    if (colorOrder[a.color] !== colorOrder[b.color]) {
      return colorOrder[a.color] - colorOrder[b.color];
    }
    return a.value - b.value;
  });

  // Lay out 15 tiles cleanly across the 3x8 rack (6 + 6 + 3)
  const rackSlots: (Tile | null)[] = Array(24).fill(null);
  senHand.slice(0, 6).forEach((t, i) => {
    rackSlots[i] = t;
  });
  senHand.slice(6, 12).forEach((t, i) => {
    rackSlots[8 + i] = t;
  });
  senHand.slice(12, 15).forEach((t, i) => {
    rackSlots[16 + i] = t;
  });

  const drawPreviewTile: Tile = {
    id: 'discard-preview',
    color: 'red',
    value: 7,
  };

  // Start of hand: no player has discarded yet (Sen holds 15 tiles and discards first!)
  const discards: DiscardBoxMap = {
    topLeft: null,
    topRight: null,
    bottomLeft: null,
    bottomRight: null,
  };

  return {
    indicatorTile,
    okeySpec,
    drawPreviewTile,
    deck,
    rackSlots,
    botHands: {
      zeynep: zeynepHand,
      baran: baranHand,
      karsi: karsiHand,
    },
    discards,
  };
}
