import { Menu, Moon, RefreshCw, Sun } from "lucide-react";
import type { HealthResponse } from "../types";

interface TopBarProps {
  title: string;
  subtitle?: string;
  health: HealthResponse | null;
  darkMode: boolean;
  onToggleTheme: () => void;
  onRefresh: () => void;
  onOpenMobileMenu: () => void;
  refreshing?: boolean;
}

export function TopBar({
  title,
  subtitle,
  health,
  darkMode,
  onToggleTheme,
  onRefresh,
  onOpenMobileMenu,
  refreshing,
}: TopBarProps) {
  const isLiveMode = health?.mode === "live";
  const hasDemoData = Boolean(health?.demo_data_loaded);

  return (
    <header className="sticky top-0 z-20 min-h-16 px-4 sm:px-6 py-2.5 border-b border-zinc-200 dark:border-[#222229] bg-white/95 dark:bg-[#08080a]/95 backdrop-blur-md flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-2 -ml-1 rounded-lg border border-zinc-200 dark:border-[#222229] bg-white dark:bg-[#111115] text-zinc-700 dark:text-zinc-300 hover:border-orange-500/50 shrink-0"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="text-sm sm:text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden sm:block text-xs text-zinc-500 dark:text-zinc-400 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {isLiveMode ? (
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[10px] font-semibold tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              LIVE MODE
            </span>
            {hasDemoData && (
              <span
                title="Seeded demo records are present alongside your live data"
                className="hidden md:inline-flex items-center px-2 py-1 rounded font-mono text-[10px] font-semibold tracking-wider bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30"
              >
                + DEMO
              </span>
            )}
          </div>
        ) : (
          <span
            title="Running on deterministic demo seed data + real local FFmpeg/PySceneDetect/MoviePy pipeline"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[10px] font-semibold tracking-wider bg-orange-500/15 text-orange-700 dark:text-orange-400 border border-orange-500/30"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
            DEMO DATA
          </span>
        )}

        <button
          type="button"
          onClick={onRefresh}
          title="Refresh data"
          aria-label="Refresh data"
          className="p-2 rounded-lg border border-zinc-200 dark:border-[#222229] bg-white dark:bg-[#111115] text-zinc-600 dark:text-zinc-300 hover:border-orange-500/50 hover:text-orange-500 transition-colors"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin text-orange-500" : ""}`} />
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={darkMode ? "Switch to light mode" : "Switch to cinema dark mode"}
          aria-label={darkMode ? "Switch to light mode" : "Switch to cinema dark mode"}
          className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-[#222229] bg-white dark:bg-[#111115] text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:border-orange-500/50 transition-colors"
        >
          {darkMode ? (
            <Sun className="h-4 w-4 text-orange-400" />
          ) : (
            <Moon className="h-4 w-4 text-orange-600" />
          )}
          <span className="hidden sm:inline">{darkMode ? "Light" : "Dark"}</span>
        </button>
      </div>
    </header>
  );
}
