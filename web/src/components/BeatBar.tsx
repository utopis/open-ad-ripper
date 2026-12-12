import type { BeatPreview } from "../types";

export const BEAT_COLORS: Record<string, { bg: string; hex: string; text: string; label: string }> = {
  hook: { bg: "bg-amber-500", hex: "#F59E0B", text: "text-amber-400", label: "Hook" },
  problem: { bg: "bg-rose-500", hex: "#EF4444", text: "text-rose-400", label: "Problem" },
  proof: { bg: "bg-emerald-500", hex: "#10B981", text: "text-emerald-400", label: "Proof" },
  offer: { bg: "bg-violet-500", hex: "#8B5CF6", text: "text-violet-400", label: "Offer" },
  cta: { bg: "bg-blue-500", hex: "#3B82F6", text: "text-blue-400", label: "CTA" },
};

interface BeatBarProps {
  beats: BeatPreview[];
  selectedIndex?: number | null;
  onSelect?: (index: number) => void;
  compact?: boolean;
}

export function BeatBar({ beats, selectedIndex, onSelect, compact = false }: BeatBarProps) {
  const total = beats.reduce((acc, b) => acc + Math.max(0.2, b.duration_sec), 0) || 1;

  return (
    <div className="space-y-1.5">
      <div className={`w-full flex overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-900 ${compact ? "h-2.5" : "h-8 gap-0.5 p-0.5"}`}>
        {beats.map((b, idx) => {
          const pct = (Math.max(0.2, b.duration_sec) / total) * 100;
          const meta = BEAT_COLORS[b.beat_type] || BEAT_COLORS.proof;
          const isSelected = selectedIndex === idx;
          return (
            <button
              key={`${b.beat_type}-${idx}`}
              type="button"
              onClick={() => onSelect?.(idx)}
              style={{ width: `${pct}%` }}
              title={`${meta.label}: ${b.start_sec.toFixed(1)}s–${b.end_sec.toFixed(1)}s (${b.duration_sec.toFixed(1)}s)`}
              className={`${meta.bg} relative flex items-center justify-center transition-all ${
                onSelect ? "cursor-pointer hover:brightness-110" : "cursor-default"
              } ${compact ? "" : "rounded-[4px]"} ${
                isSelected ? "ring-2 ring-white dark:ring-zinc-100 brightness-115" : "opacity-85"
              }`}
            >
              {!compact && pct >= 11 && (
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-950 truncate px-1">
                  {meta.label} {b.duration_sec.toFixed(1)}s
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
          {Object.entries(BEAT_COLORS).map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${meta.bg}`} />
              <span>{meta.label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
