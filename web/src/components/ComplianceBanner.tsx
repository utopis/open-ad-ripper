import { ShieldAlert } from "lucide-react";

export function ComplianceBanner() {
  return (
    <div className="rounded-xl border border-amber-500/25 bg-amber-500/8 dark:bg-amber-500/[0.06] px-4 py-2.5 flex items-start sm:items-center gap-3 text-xs text-amber-900 dark:text-amber-200/90">
      <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
      <p className="leading-relaxed">
        <strong className="font-semibold text-amber-950 dark:text-amber-200">
          Copyright &amp; Ad-Policy Notice:
        </strong>{" "}
        Use structure and timing, not competitor footage or word-for-word scripts. Always film or generate original B-roll and transmuted copy for your own brand before launching paid media.
      </p>
    </div>
  );
}
