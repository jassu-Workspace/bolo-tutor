const PATHS = {
  mic: "M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 15Zm-6.5-4a6.5 6.5 0 0 0 13 0M12 17.5V21m-3.5 0h7",
  book: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Zm0 15A2.5 2.5 0 0 0 6.5 23H20v-5",
  quiz: "M9 9a3 3 0 1 1 4.2 2.75c-.8.35-1.2 1-1.2 1.85V14m0 3.5v.1M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
  play: "M8 5.5v13l11-6.5Z",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  check: "m5 12.5 4.5 4.5L19 7.5",
  cross: "M7 7l10 10M17 7 7 17",
  repeat: "M4 12a8 8 0 0 1 13.7-5.7L20 8.5M20 3v5.500h-5.5M20 12a8 8 0 0 1-13.7 5.7L4 15.5M4 21v-5.5h5.5",
  keyboard: "M3 7.5h18v10H3Zm4 3.5h.1m3.9 0h.1m3.9 0h.1M8 14.5h8",
} as const;

export type IconName = keyof typeof PATHS;

/** Decorative line icons. The button or heading around them carries the words. */
export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === "play" ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The product mark: five voice bars. */
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="vaani-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF9F1C" />
          <stop offset="0.5" stopColor="#E2476B" />
          <stop offset="1" stopColor="#5B21B6" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#vaani-mark)" />
      <path
        d="M12 21v6M18 15v18M24 10v28M30 16v16M36 21v6"
        stroke="#fff"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
