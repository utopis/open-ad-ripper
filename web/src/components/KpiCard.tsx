import type { ReactNode } from "react";

interface KpiCardProps {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: ReactNode;
  accent?: string;
}

export function KpiCard({ label, value, sublabel, icon, accent = "text-violet-400" }: KpiCardProps) {
  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
        <div className={`p-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-900 ${accent}`}>{icon}</div>
      </div>
      <div className="mt-2.5 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 font-mono">
        {value}
      </div>
      {sublabel && (
        <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{sublabel}</div>
      )}
    </div>
  );
}
