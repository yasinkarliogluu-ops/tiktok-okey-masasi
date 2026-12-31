import { Tile } from '../types/okey';
import {
  BLACK_TILE_DOT_CLASS,
  BLACK_TILE_TEXT_CLASS,
  CREAM_TILE_DOT_CLASS,
  CREAM_TILE_TEXT_CLASS,
} from '../utils/okeyLogic';

interface BlackOkeyTileProps {
  tile: Tile;
  variant?: 'black' | 'cream';
  size?: 'sm' | 'center' | 'rack';
  className?: string;
}

export function BlackOkeyTile({
  tile,
  variant = 'black',
  size = 'rack',
  className = '',
}: BlackOkeyTileProps) {

  // Sahte OKEY tile — NOT a wildcard; strictly represents the Okey number (tile.value)
  if (tile.isFakeOkey) {
    const dimClass =
      size === 'sm'
        ? 'w-[34px] h-[44px] rounded-[6px]'
        : size === 'center'
        ? 'w-[38px] h-[52px] rounded-[7px]'
        : 'w-full h-full rounded-[6px]';

    const valueClass =
      size === 'sm' ? 'text-[16px]' : size === 'center' ? 'text-[19px]' : 'text-[17px] sm:text-[19px]';

    return (
      <div
        aria-label={`Sahte Okey, sadece ${tile.value} yerine geçer`}
        className={`relative flex flex-col items-center justify-center ${dimClass} bg-gradient-to-b from-[#2b3446] via-[#1b2230] to-[#0e131d] border-[1.5px] border-dashed border-slate-300/80 shadow-[inset_0_1px_4px_rgba(255,255,255,0.16),0_2px_6px_rgba(0,0,0,0.65)] select-none ${className}`}
      >
        <span
          className={`font-display font-extrabold leading-none tabular-nums text-white ${valueClass}`}
        >
          {tile.value}
        </span>
        <span className="mt-1 text-[7px] font-extrabold tracking-wider text-slate-200 leading-none uppercase">
          SAHTE
        </span>
      </div>
    );
  }

  const isCream = variant === 'cream';
  const surfaceClass = isCream ? 'cream-okey-tile' : 'black-okey-tile';
  const textClass = isCream
    ? CREAM_TILE_TEXT_CLASS[tile.color]
    : BLACK_TILE_TEXT_CLASS[tile.color];
  const dotClass = isCream
    ? CREAM_TILE_DOT_CLASS[tile.color]
    : BLACK_TILE_DOT_CLASS[tile.color];

  if (size === 'sm') {
    return (
      <div
        className={`${surfaceClass} relative flex flex-col items-center justify-center rounded-[6px] w-[34px] h-[44px] select-none ${className}`}
      >
        <span
          className={`font-display font-extrabold text-[19px] leading-none tabular-nums ${textClass}`}
        >
          {tile.value}
        </span>
        <span className={`w-2 h-2 rounded-full mt-1 ${dotClass}`} />
      </div>
    );
  }

  if (size === 'center') {
    return (
      <div
        className={`${surfaceClass} relative flex flex-col items-center justify-center rounded-[7px] w-[38px] h-[52px] select-none ${className}`}
      >
        <span
          className={`font-display font-extrabold text-[22px] leading-none tabular-nums ${textClass}`}
        >
          {tile.value}
        </span>
        <span className={`w-2.5 h-2.5 rounded-full mt-1.5 ${dotClass}`} />
      </div>
    );
  }

  // Rack tile: crisp black body with vivid red/blue/orange digit and dot below
  return (
    <div
      className={`${surfaceClass} relative flex flex-col items-center justify-center rounded-[6px] w-full h-full select-none ${className}`}
    >
      <span
        className={`font-display font-extrabold text-[19px] sm:text-[21px] leading-none tabular-nums ${textClass}`}
      >
        {tile.value}
      </span>
      <span className={`w-2 h-2 rounded-full mt-1 ${dotClass}`} />
    </div>
  );
}
