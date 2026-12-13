import {
  Clapperboard,
  ExternalLink,
  Film,
  LayoutDashboard,
  Scissors,
  Settings,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import type { NavPage } from "../types";

interface SidebarProps {
  currentPage: NavPage;
  onNavigate: (page: NavPage) => void;
  counts?: {
    rips: number;
    scripts: number;
    render_jobs: number;
    brand_profiles: number;
  };
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const NAV_ITEMS: {
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
  countKey?: keyof NonNullable<SidebarProps["counts"]>;
}[] = [
  { id: "dashboard", label: "Overview", icon: LayoutDashboard },
  { id: "library", label: "Rip Library", icon: Film, countKey: "rips" },
  { id: "transmute", label: "Transmute Studio", icon: Sparkles, countKey: "scripts" },
  { id: "renders", label: "Render Queue", icon: Clapperboard, countKey: "render_jobs" },
  { id: "brands", label: "Brand Profiles", icon: Tag, countKey: "brand_profiles" },
  { id: "settings", label: "Settings & Connect", icon: Settings },
];

export function Sidebar({
  currentPage,
  onNavigate,
  counts,
  mobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (id: NavPage) => {
    onNavigate(id);
    onCloseMobile?.();
  };

  const navContent = (
    <div className="flex flex-col justify-between h-full">
      <div>
        {/* AI Commerce Wordmark + Product Title */}
        <div className="px-5 py-5 border-b border-zinc-200 dark:border-[#222229]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-9 w-9 shrink-0 rounded-lg bg-orange-500 ring-1 ring-orange-400/40 flex items-center justify-center">
                <Scissors className="h-4.5 w-4.5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-600 dark:text-orange-500">
                  AI COMMERCE
                </div>
                <div className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight truncate">
                  Open Ad Ripper
                </div>
              </div>
            </div>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="lg:hidden p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-[#1a1a20]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-mono text-[10px] font-semibold uppercase tracking-[0.08em] bg-orange-500/15 text-orange-700 dark:text-orange-400 border border-orange-500/30">
              <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
              EDIT DECK · $0/MO
            </span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="p-3 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              currentPage === item.id ||
              (currentPage === "rip-detail" && item.id === "library");
            const badge = item.countKey && counts ? counts[item.countKey] : undefined;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-orange-500/15 text-orange-700 dark:text-orange-400 border border-orange-500/35 font-semibold"
                    : "border border-transparent text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-[#16161c] hover:text-zinc-900 dark:hover:text-zinc-100"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-orange-500" : ""}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {badge !== undefined && (
                  <span
                    className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded shrink-0 ${
                      active
                        ? "bg-orange-500 text-white font-semibold"
                        : "bg-zinc-100 dark:bg-[#18181f] border border-zinc-200 dark:border-[#222229] text-zinc-500 dark:text-zinc-400"
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer: AI Commerce Community Link */}
      <div className="p-4 border-t border-zinc-200 dark:border-[#222229] space-y-3">
        <div className="rounded-lg bg-zinc-100/80 dark:bg-[#111115] border border-zinc-200 dark:border-[#222229] p-3">
          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Scale Winning Creatives
          </div>
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Free open-source creative workflow by the AI Commerce Community.
          </p>
          <a
            href="https://ai-commerce-community.up.railway.app"
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-500 hover:underline"
          >
            <span>AI Commerce Community</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="text-[10px] font-mono text-zinc-500 flex items-center justify-between px-1">
          <span>MIT OPEN SOURCE</span>
          <span>v1.0.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 border-r border-zinc-200 dark:border-[#222229] bg-white dark:bg-[#0b0b0e] flex-col min-h-screen sticky top-0 h-screen overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/80"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white dark:bg-[#0b0b0e] border-r border-zinc-200 dark:border-[#222229] h-full overflow-y-auto shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
