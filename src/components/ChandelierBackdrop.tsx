import palaceBgImg from '../assets/images/palace_purple_bg_1798724561028.jpg';

export function ChandelierBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#160628]"
    >
      <img
        src={palaceBgImg}
        alt=""
        className="w-full h-full object-cover object-center"
      />
      {/* Subtle scrim so gold typography and red oval table stay ultra crisp */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#160524]/38 via-[#12041f]/22 to-[#0b0214]/55" />
    </div>
  );
}
