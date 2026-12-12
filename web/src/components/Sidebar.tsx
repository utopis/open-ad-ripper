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
        <div className="px-5 py-5 border-b border-zinc-200 dark:border-zinc-800/80">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 shrink-0 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-500/20">
                <Scissors className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-violet-600 dark:text-violet-400">
                  AI Commerce
                </div>
                <div className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50 leading-tight truncate">
                  Open Ad Ripper
                </div>
              </div>
            </div>
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="lg:hidden p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-2.5 text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Rip, Script &amp; Auto-Edit Pipeline · $0/mo Self-Hosted
          </p>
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
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-violet-600/12 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 border border-violet-500/25"
                    : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-100 border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badge !== undefined && (
                  <span
                    className={`text-[11px] font-mono px-1.5 py-0.5 rounded-md shrink-0 ${
                      active
                        ? "bg-violet-500/20 text-violet-700 dark:text-violet-200"
                        : "bg-zinc-100 dark:bg-zinc-800/80 text-zinc-500 dark:text-zinc-400"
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
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-3">
        <div className="rounded-lg bg-zinc-100/80 dark:bg-[#131318] border border-zinc-200 dark:border-zinc-800 p-3">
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
            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:underline"
          >
            <span>AI Commerce Community</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <div className="text-[10px] text-zinc-500 flex items-center justify-between px-1">
          <span>MIT Open Source</span>
          <span className="font-mono">v1.0.0</span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0d0d10] flex-col min-h-screen sticky top-0 h-screen overflow-y-auto">
        {navContent}
      </aside>

      {/* Mobile drawer overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-white dark:bg-[#0d0d10] border-r border-zinc-200 dark:border-zinc-800 h-full overflow-y-auto shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
