/** Emblemas temáticos das pastas e cursos de estudo (traço na cor do tema). */
export type StudyIconName = "seed" | "percent" | "shield" | "candles" | "building" | "coin" | "globe" | "target" | "radar" | "brain" | "chip";

const PATHS: Record<StudyIconName, React.ReactNode> = {
  seed: <><path d="M12 21v-9" /><path d="M12 12C12 8 9.5 5.5 4.5 5.5 4.5 9.5 7 12 12 12Z" /><path d="M12 14.5c0-4 2.5-6.5 7.5-6.5 0 4-2.5 6.5-7.5 6.5Z" /></>,
  percent: <><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>,
  shield: <><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6L12 3Z" /><path d="m8.8 12 2.2 2.2 4.2-4.4" /></>,
  candles: <><path d="M7 3v18M17 3v18" /><rect x="5" y="7" width="4" height="8" rx="1" /><rect x="15" y="5" width="4" height="10" rx="1" /></>,
  building: <><path d="M4 21V4.5A1.5 1.5 0 0 1 5.5 3h7A1.5 1.5 0 0 1 14 4.5V21" /><path d="M14 9h4.5A1.5 1.5 0 0 1 20 10.5V21M2.5 21h19" /><path d="M7.5 7.5h3M7.5 11.5h3M7.5 15.5h3" /></>,
  coin: <><circle cx="12" cy="12" r="9" /><path d="M14.8 9.2c-.5-.8-1.5-1.3-2.8-1.3-1.7 0-2.9.9-2.9 2.1 0 2.8 5.9 1.4 5.9 4.1 0 1.2-1.2 2.1-3 2.1-1.4 0-2.4-.5-3-1.4M12 6.2v1.7M12 16.3V18" /></>,
  globe: <><circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3c2.6 2.6 3.8 5.6 3.8 9S14.6 18.4 12 21c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z" /></>,
  target: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.3" /></>,
  radar: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="4.5" /><path d="m12 12 6.2-5.6" /><circle cx="15.6" cy="15" r="1" /></>,
  brain: <><path d="M11.5 5.2A3 3 0 0 0 6.2 6.8 3.2 3.2 0 0 0 4.6 12a3.2 3.2 0 0 0 1.8 5.1 3 3 0 0 0 5.1 1.3V5.2Z" /><path d="M12.5 5.2a3 3 0 0 1 5.3 1.6 3.2 3.2 0 0 1 1.6 5.2 3.2 3.2 0 0 1-1.8 5.1 3 3 0 0 1-5.1 1.3" /><path d="M8.5 10.5h3M12.5 13.5h3" /></>,
  chip: <><rect x="7" y="7" width="10" height="10" rx="1.5" /><path d="M10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5" /><path d="M10 10h4v4h-4z" /></>,
};

export function StudyIcon({ name, className }: { name: StudyIconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" strokeLinejoin="miter" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}
