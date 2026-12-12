import type { AspectRatioPreset } from "../types";

interface SafeZoneOverlayProps {
  preset: AspectRatioPreset;
  captionPreview?: string;
  highlightColor?: string;
}

export function SafeZoneOverlay({
  preset,
  captionPreview = "STOP PAYING FOR BRASS",
  highlightColor = "#F59E0B",
}: SafeZoneOverlayProps) {
  const { top_pct, bottom_pct, left_pct, right_pct } = preset.safe_zone;

  const aspectClass =
    preset.id === "9:16"
      ? "aspect-[9/16] w-44"
      : preset.id === "4:5"
      ? "aspect-[4/5] w-48"
      : "aspect-square w-48";

  const words = captionPreview.split(" ");

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={`relative ${aspectClass} rounded-xl overflow-hidden border border-zinc-700 bg-[#0d0d11] shadow-inner select-none`}
      >
        {/* Top Danger Zone */}
        <div
          style={{ height: `${top_pct}%` }}
          className="absolute top-0 inset-x-0 bg-rose-500/20 border-b border-dashed border-rose-400/60 flex items-center justify-center"
        >
          <span className="text-[9px] font-mono uppercase tracking-wider text-rose-300">
            UI Top {top_pct}%
          </span>
        </div>

        {/* Right Social Rail Danger Zone */}
        <div
          style={{ width: `${right_pct}%`, top: `${top_pct}%`, bottom: `${bottom_pct}%` }}
          className="absolute right-0 bg-rose-500/15 border-l border-dashed border-rose-400/50 flex flex-col items-center justify-center gap-1.5"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-600/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-600/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-zinc-600/80" />
        </div>

        {/* Left Margin */}
        <div
          style={{ width: `${left_pct}%`, top: `${top_pct}%`, bottom: `${bottom_pct}%` }}
          className="absolute left-0 bg-zinc-700/15 border-r border-dashed border-zinc-600/40"
        />

        {/* Bottom Caption/CTA Danger Zone */}
        <div
          style={{ height: `${bottom_pct}%` }}
          className="absolute bottom-0 inset-x-0 bg-rose-500/20 border-t border-dashed border-rose-400/60 flex flex-col items-center justify-center px-2"
        >
          <span className="text-[9px] font-mono uppercase tracking-wider text-rose-300">
            CTA / Caption {bottom_pct}%
          </span>
        </div>

        {/* Safe Zone Highlighted Caption Preview */}
        <div
          style={{
            top: `${top_pct}%`,
            bottom: `${bottom_pct}%`,
            left: `${left_pct}%`,
            right: `${right_pct}%`,
          }}
          className="absolute border border-emerald-400/40 bg-emerald-500/[0.04] flex flex-col items-center justify-end pb-4 px-2"
        >
          <span className="text-[8px] font-mono uppercase text-emerald-400/80 mb-auto pt-1">
            SAFE ZONE
          </span>
          <div className="px-2 py-1 rounded bg-black/75 text-center leading-tight">
            {words.map((w, i) => (
              <span
                key={i}
                style={{ color: i === 1 ? highlightColor : "#FAFAFA" }}
                className="text-[10px] font-extrabold tracking-wide mr-1"
              >
                {w}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div className="text-center max-w-[220px]">
        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {preset.id} · {preset.width}×{preset.height}
        </div>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
          {preset.safe_zone.notes}
        </p>
      </div>
    </div>
  );
}
