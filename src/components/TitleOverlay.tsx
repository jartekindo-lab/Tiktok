interface TitleOverlayProps {
  onStart: () => void;
}

export function TitleOverlay({ onStart }: TitleOverlayProps) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between px-6 pt-12 pb-10">
      {/* Custom SVG Title Emblem anchored in calm upper night sky */}
      <div className="flex flex-col items-center text-center">
        <svg
          viewBox="0 0 360 118"
          className="h-auto w-full max-w-[318px] drop-shadow-[0_6px_14px_rgba(0,0,0,0.6)]"
          role="img"
          aria-label="Pos Ronda Malam"
        >
          {/* Warm wooden signboard crest */}
          <rect
            x="22"
            y="14"
            width="316"
            height="86"
            rx="18"
            fill="#1f293d"
            stroke="#f59e0b"
            strokeWidth="4"
          />
          <rect
            x="30"
            y="22"
            width="300"
            height="70"
            rx="12"
            fill="none"
            stroke="#fde68a"
            strokeOpacity="0.32"
            strokeWidth="1.5"
          />
          {/* Small lantern left & right */}
          <circle cx="52" cy="57" r="9" fill="#fde047" opacity="0.22" />
          <circle cx="52" cy="57" r="4.5" fill="#fef08a" />
          <circle cx="308" cy="57" r="9" fill="#fde047" opacity="0.22" />
          <circle cx="308" cy="57" r="4.5" fill="#fef08a" />

          <text
            x="180"
            y="53"
            textAnchor="middle"
            fill="#fde68a"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontWeight="700"
            fontSize="31"
            letterSpacing="0.5"
          >
            POS RONDA
          </text>
          <text
            x="180"
            y="79"
            textAnchor="middle"
            fill="#f8fafc"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontWeight="600"
            fontSize="19"
            letterSpacing="2.8"
          >
            MALAM HARI
          </text>
        </svg>

        <p className="mt-2.5 max-w-[250px] text-[13px] font-medium leading-snug text-amber-50/92 drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
          Simulasi 3D satpam kompleks interaktif untuk TikTok Live
        </p>
      </div>

      {/* Primary Start CTA anchored over open asphalt road */}
      <div className="pointer-events-auto flex flex-col items-center gap-3">
        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="font-display cursor-pointer rounded-2xl border-2 border-amber-200 bg-amber-500 px-9 py-3.5 text-lg font-bold tracking-wide text-slate-950 shadow-[0_8px_24px_rgba(245,158,11,0.45)] transition-transform duration-150 hover:scale-[1.03] hover:bg-amber-400 active:scale-[0.98]"
        >
          Mulai Jaga
        </button>

        <div className="text-[11px] font-medium tracking-wide text-amber-100/80 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
          Spasi Mulai · Geser 3D · H Panel · M Suara
        </div>
      </div>
    </div>
  );
}
