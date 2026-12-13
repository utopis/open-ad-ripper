import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { api } from "./api/client";
import { ComplianceBanner } from "./components/ComplianceBanner";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { BrandProfilesPage } from "./pages/BrandProfilesPage";
import { DashboardPage } from "./pages/DashboardPage";
import { RenderQueuePage } from "./pages/RenderQueuePage";
import { RipDetailPage } from "./pages/RipDetailPage";
import { RipLibraryPage } from "./pages/RipLibraryPage";
import { SettingsPage } from "./pages/SettingsPage";
import { TransmuteStudioPage } from "./pages/TransmuteStudioPage";
import type {
  BrandProfile,
  DashboardResponse,
  HealthResponse,
  NavPage,
  PresetsResponse,
  RenderJob,
  RipDetail,
  RipSummary,
  ScriptSummary,
} from "./types";

const THEME_STORAGE_KEY = "open-ad-ripper-theme";

function getInitialDarkMode(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light") return false;
    if (saved === "dark") return true;
  } catch {
    // ignore storage errors
  }
  return true;
}

const PAGE_TITLES: Record<NavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Creative Intelligence Overview",
    subtitle: "Rip winning DTC structures, transmute scripts, and auto-edit 9:16 creatives locally.",
  },
  library: {
    title: "Rip Library",
    subtitle: "Winning ad structures broken into scenes, word timestamps, and 5-beat frameworks.",
  },
  "rip-detail": {
    title: "Rip Timeline & Breakdown",
    subtitle: "PySceneDetect scene filmstrip, beat pacing bands, and word-level transcript.",
  },
  transmute: {
    title: "Transmute Studio",
    subtitle: "Rewrite winning beat pacing for your DTC brand + generate Seedance video prompts.",
  },
  renders: {
    title: "Auto-Edit Render Queue",
    subtitle: "Silence-cut & MoviePy v2 assembled exports with safe-zone caption overlays.",
  },
  brands: {
    title: "Brand Profiles",
    subtitle: "Configure your product USPs, offers, tone, and compliance guardrails.",
  },
  settings: {
    title: "Settings & Integrations",
    subtitle: "Connect Ollama, Anthropic, Gemini, whisperX, Cloudflare R2, or Open Ad Spy.",
  },
};

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [page, setPage] = useState<NavPage>("dashboard");
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [openingRip, setOpeningRip] = useState(false);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [presets, setPresets] = useState<PresetsResponse | null>(null);
  const [rips, setRips] = useState<RipSummary[]>([]);
  const [scripts, setScripts] = useState<ScriptSummary[]>([]);
  const [renders, setRenders] = useState<RenderJob[]>([]);
  const [brands, setBrands] = useState<BrandProfile[]>([]);

  const [selectedRip, setSelectedRip] = useState<RipDetail | null>(null);
  const [transmuteSourceRipId, setTransmuteSourceRipId] = useState<number | null>(null);
  const [transmuteScriptId, setTransmuteScriptId] = useState<number | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    if (darkMode) html.classList.add("dark");
    else html.classList.remove("dark");
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const loadAll = useCallback(async () => {
    setRefreshing(true);
    setGlobalError(null);
    try {
      const [h, d, p, r, sc, rn, bp] = await Promise.all([
        api.health(),
        api.dashboard(),
        api.presets(),
        api.listRips(),
        api.listScripts(),
        api.listRenders(),
        api.listBrandProfiles(),
      ]);
      setHealth(h);
      setDashboard(d);
      setPresets(p);
      setRips(r);
      setScripts(sc);
      setRenders(rn);
      setBrands(bp);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "Unable to reach the Open Ad Ripper API. Make sure the server is running."
      );
    } finally {
      setRefreshing(false);
      setInitialLoading(false);
    }
  }, []);

  const refreshRendersOnly = useCallback(async () => {
    try {
      const rn = await api.listRenders();
      setRenders(rn);
      const stillActive = rn.some((j) => j.status === "queued" || j.status === "processing");
      if (!stillActive) {
        const [h, d] = await Promise.all([api.health(), api.dashboard()]);
        setHealth(h);
        setDashboard(d);
      }
    } catch {
      // silent background poll failure; manual refresh shows errors
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleOpenRip = async (ripId: number) => {
    setOpeningRip(true);
    setGlobalError(null);
    try {
      const detail = await api.getRip(ripId);
      setSelectedRip(detail);
      setPage("rip-detail");
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "Failed to load rip details.");
    } finally {
      setOpeningRip(false);
    }
  };

  const handleTransmuteRip = (ripId: number) => {
    setTransmuteSourceRipId(ripId);
    setTransmuteScriptId(null);
    setPage("transmute");
  };

  const handleOpenScript = (scriptId: number) => {
    setTransmuteScriptId(scriptId);
    setPage("transmute");
  };

  const handleRenderQueued = async () => {
    await loadAll();
    setPage("renders");
  };

  const meta = PAGE_TITLES[page];

  return (
    <div className="min-h-screen flex bg-zinc-50 text-zinc-900 dark:bg-transparent dark:text-zinc-100">
      <Sidebar
        currentPage={page}
        onNavigate={(next) => setPage(next)}
        counts={health?.counts}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          title={meta.title}
          subtitle={meta.subtitle}
          health={health}
          darkMode={darkMode}
          onToggleTheme={() => setDarkMode((d) => !d)}
          onRefresh={loadAll}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          refreshing={refreshing}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          <ComplianceBanner />

          {globalError && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200">
              <div className="flex items-start sm:items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5 sm:mt-0" />
                <span>{globalError}</span>
              </div>
              <button
                type="button"
                onClick={loadAll}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {openingRip && (
            <div className="rounded-lg border border-orange-500/35 bg-orange-500/10 px-4 py-2.5 text-xs font-mono text-orange-700 dark:text-orange-300 flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-orange-500" />
              Loading rip timeline and scenes...
            </div>
          )}

          {initialLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl border border-zinc-200 dark:border-[#222229] bg-white dark:bg-[#111115] animate-pulse p-4"
                  >
                    <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-[#222229]" />
                    <div className="mt-4 h-7 w-16 rounded bg-zinc-200 dark:bg-[#222229]" />
                    <div className="mt-2 h-2.5 w-32 rounded bg-zinc-100 dark:bg-[#1a1a20]" />
                  </div>
                ))}
              </div>
              <div className="h-64 rounded-xl border border-zinc-200 dark:border-[#222229] bg-white dark:bg-[#111115] animate-pulse flex items-center justify-center text-xs font-mono text-zinc-500 gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-orange-500" />
                Loading Open Ad Ripper editing bay...
              </div>
            </div>
          ) : (
            <>
              {page === "dashboard" && (
                <DashboardPage
                  dashboard={dashboard}
                  darkMode={darkMode}
                  onOpenRip={handleOpenRip}
                  onTransmuteRip={handleTransmuteRip}
                  onReload={loadAll}
                />
              )}

              {page === "library" && (
                <RipLibraryPage
                  rips={rips}
                  onOpenRip={handleOpenRip}
                  onTransmuteRip={handleTransmuteRip}
                  onReload={loadAll}
                />
              )}

              {page === "rip-detail" && (
                <RipDetailPage
                  rip={selectedRip}
                  onBack={() => setPage("library")}
                  onTransmute={handleTransmuteRip}
                  onOpenScript={handleOpenScript}
                />
              )}

              {page === "transmute" && (
                <TransmuteStudioPage
                  rips={rips}
                  brands={brands}
                  scripts={scripts}
                  presets={presets}
                  initialRipId={transmuteSourceRipId}
                  initialScriptId={transmuteScriptId}
                  onRenderQueued={handleRenderQueued}
                  onReload={loadAll}
                />
              )}

              {page === "renders" && (
                <RenderQueuePage
                  jobs={renders}
                  scripts={scripts}
                  onReload={loadAll}
                  onPollRenders={refreshRendersOnly}
                />
              )}

              {page === "brands" && (
                <BrandProfilesPage brands={brands} onReload={loadAll} />
              )}

              {page === "settings" && <SettingsPage onReloadAll={loadAll} />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
