import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  Flame,
  Loader2,
  Play,
  Scissors,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api/client";
import { BeatBar } from "../components/BeatBar";
import { KpiCard } from "../components/KpiCard";
import type { DashboardResponse, RipSummary } from "../types";
import { downloadCsv } from "../utils/csv";

interface DashboardPageProps {
  dashboard: DashboardResponse | null;
  darkMode: boolean;
  onOpenRip: (ripId: number) => void;
  onTransmuteRip: (ripId: number) => void;
  onReload: () => Promise<void>;
}

export function DashboardPage({
  dashboard,
  darkMode,
  onOpenRip,
  onTransmuteRip,
  onReload,
}: DashboardPageProps) {
  const [url, setUrl] = useState("");
  const [category, setCategory] = useState("Waterproof Jewelry");
  const [ripping, setRipping] = useState(false);
  const [ripSuccess, setRipSuccess] = useState<string | null>(null);
  const [ripError, setRipError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<"hook_score" | "days_active" | "duration_sec">("hook_score");
  const [sortAsc, setSortAsc] = useState(false);

  const filteredRips = useMemo(() => {
    const list = dashboard?.recent_rips || [];
    const needle = search.trim().toLowerCase();
    const matched = needle
      ? list.filter(
          (r) =>
            r.title.toLowerCase().includes(needle) ||
            r.advertiser_name.toLowerCase().includes(needle) ||
            r.brand_category.toLowerCase().includes(needle) ||
            r.hook_text.toLowerCase().includes(needle)
        )
      : list;
    return [...matched].sort((a, b) => {
      const diff = Number(a[sortField]) - Number(b[sortField]);
      return sortAsc ? diff : -diff;
    });
  }, [dashboard, search, sortField, sortAsc]);

  const handleQuickRip = async (synthetic: boolean) => {
    setRipSuccess(null);
    setRipError(null);
    if (!synthetic && !url.trim()) {
      setRipError("Paste an ad URL first, or click \"Run Synthetic Local Pipeline\" to test with a generated ad.");
      return;
    }
    setRipping(true);
    try {
      const targetUrl = synthetic
        ? `demo://synthetic-dtc-ad-${Date.now().toString().slice(-4)}`
        : url.trim();
      const created = await api.createRip({
        url: targetUrl,
        brand_category: category,
        use_demo_synthetic: synthetic,
      });
      setUrl("");
      setRipSuccess(`Ripped "${created.title}" — ${created.scene_count} scenes detected via PySceneDetect.`);
      await onReload();
      onOpenRip(created.id);
    } catch (err) {
      setRipError(err instanceof Error ? err.message : "Rip failed");
    } finally {
      setRipping(false);
    }
  };

  const toggleSort = (field: "hook_score" | "days_active" | "duration_sec") => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleExportTable = () => {
    downloadCsv(
      "open-ad-ripper-recent-rips.csv",
      ["ID", "Title", "Advertiser", "Category", "Platform", "Hook Score", "Days Active", "Duration (s)", "Scenes", "Demo", "Hook"],
      filteredRips.map((r: RipSummary) => [
        r.id,
        r.title,
        r.advertiser_name,
        r.brand_category,
        r.source_platform,
        r.hook_score,
        r.days_active,
        r.duration_sec,
        r.scene_count,
        r.is_demo ? "demo" : "live",
        r.hook_text,
      ])
    );
  };

  const kpis = dashboard?.kpis;
  const chartGridColor = darkMode ? "#27272a" : "#e4e4e7";
  const chartTickColor = darkMode ? "#a1a1aa" : "#52525b";
  const tooltipStyle = darkMode
    ? {
        backgroundColor: "#111114",
        borderColor: "#27272a",
        borderRadius: "8px",
        color: "#f4f4f5",
        fontSize: "12px",
      }
    : {
        backgroundColor: "#ffffff",
        borderColor: "#e4e4e7",
        borderRadius: "8px",
        color: "#18181b",
        fontSize: "12px",
      };

  const hasChartData = (kpis?.total_rips ?? 0) > 0;

  return (
    <div className="space-y-6">
      {/* Quick Rip Bar */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <Scissors className="h-4 w-4 text-violet-500 shrink-0" />
              Rip Any Winning Ad into Beats, Transcript &amp; Transmutable Script
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Paste a TikTok, Meta Ad Library, Reels, or YouTube URL — or run the local FFmpeg + PySceneDetect synthetic pipeline instantly.
            </p>
          </div>
          <button
            type="button"
            disabled={ripping}
            onClick={() => handleQuickRip(true)}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 transition-colors disabled:opacity-50 shrink-0"
          >
            {ripping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Run Synthetic Local Pipeline
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleQuickRip(false);
          }}
          className="mt-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste ad URL (e.g. https://www.tiktok.com/@brand/video/... or demo://hook-test)"
            className="flex-1 min-w-0 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3.5 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:border-violet-500"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Ad category"
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-violet-500"
          >
            <option>Waterproof Jewelry</option>
            <option>Clinical Skincare</option>
            <option>Beauty &amp; Cosmetics</option>
            <option>Supplements &amp; Wellness</option>
            <option>Beauty &amp; Haircare</option>
          </select>
          <button
            type="submit"
            disabled={ripping}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors disabled:opacity-50 shrink-0"
          >
            {ripping ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}
            Rip Ad
          </button>
        </form>

        {ripSuccess && (
          <div className="mt-3 text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{ripSuccess}</span>
          </div>
        )}
        {ripError && (
          <div className="mt-3 text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{ripError}</span>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Ripped Winning Ads"
          value={kpis?.total_rips ?? 0}
          sublabel={`Avg duration ${kpis?.avg_duration_sec ?? 0}s · PySceneDetect`}
          icon={<Film className="h-4 w-4" />}
          accent="text-violet-500 dark:text-violet-400"
        />
        <KpiCard
          label="Avg Hook Score"
          value={`${kpis?.avg_hook_score ?? 0}/100`}
          sublabel="0–3s thumb-stop cadence benchmark"
          icon={<Flame className="h-4 w-4" />}
          accent="text-amber-500 dark:text-amber-400"
        />
        <KpiCard
          label="Transmuted Scripts"
          value={kpis?.total_scripts ?? 0}
          sublabel={`Across ${kpis?.brand_profiles ?? 0} active brand profiles`}
          icon={<Sparkles className="h-4 w-4" />}
          accent="text-emerald-600 dark:text-emerald-400"
        />
        <KpiCard
          label="Auto-Edited Renders"
          value={`${kpis?.completed_renders ?? 0} / ${kpis?.total_render_jobs ?? 0}`}
          sublabel={`${kpis?.total_silence_cut_sec ?? 0}s dead air removed`}
          icon={<Clapperboard className="h-4 w-4" />}
          accent="text-blue-600 dark:text-blue-400"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Winning Beat Pacing (Avg Seconds)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Structural blueprint across all ripped creatives
              </p>
            </div>
            <span className="text-[11px] font-mono text-zinc-500 shrink-0">5-BEAT MODEL</span>
          </div>
          {hasChartData ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard?.beat_avg_chart || []} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} opacity={0.6} />
                  <XAxis dataKey="label" tick={{ fill: chartTickColor, fontSize: 12 }} />
                  <YAxis tick={{ fill: chartTickColor, fontSize: 11 }} unit="s" />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="avg_sec" name="Avg Duration (s)" radius={[6, 6, 0, 0]}>
                    {(dashboard?.beat_avg_chart || []).map((entry) => (
                      <Cell key={entry.beat_type} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center text-center px-4 text-xs text-zinc-500">
              <Film className="h-6 w-6 text-zinc-400 mb-2" />
              No ripped ads yet. Rip an ad above to chart average beat pacing.
            </div>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Hook Score vs Days-on-Air by Winner
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Longevity &amp; opening punch across reference brands
              </p>
            </div>
            <span className="text-[11px] font-mono text-zinc-500 shrink-0">CREATIVE VELOCITY</span>
          </div>
          {hasChartData ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboard?.rip_performance || []} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} opacity={0.6} />
                  <XAxis dataKey="name" tick={{ fill: chartTickColor, fontSize: 10 }} interval={0} angle={-12} textAnchor="end" height={42} />
                  <YAxis tick={{ fill: chartTickColor, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="hook_score" name="Hook Score" fill="#8b5cf6" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="days_active" name="Days Active" fill="#f59e0b" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 flex flex-col items-center justify-center text-center px-4 text-xs text-zinc-500">
              <Flame className="h-6 w-6 text-zinc-400 mb-2" />
              No performance benchmarks yet. Rip an ad or load demo data in Settings.
            </div>
          )}
        </div>
      </div>

      {/* Sortable / Filterable Recent Rips Table */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Recent Ad Breakdowns
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Click any creative to inspect its scene timeline, word timings, and beat sheet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter rips..."
              className="flex-1 sm:flex-none rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
            />
            <button
              type="button"
              onClick={handleExportTable}
              disabled={filteredRips.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {filteredRips.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Film className="h-7 w-7 text-zinc-400 mx-auto" />
            <div className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
              {search.trim() ? "No breakdowns match your filter" : "No ripped ads yet"}
            </div>
            <p className="text-xs text-zinc-500 max-w-md mx-auto">
              {search.trim()
                ? "Try clearing your search filter to see all recent breakdowns."
                : "Paste a reference ad URL above or run the local synthetic pipeline to generate your first breakdown."}
            </p>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-violet-600 dark:text-violet-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-[#0d0d10] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Creative &amp; Hook</th>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Beat Structure</th>
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("hook_score")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Hook Score <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("days_active")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Days Active <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-semibold">
                    <button
                      type="button"
                      onClick={() => toggleSort("duration_sec")}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100"
                    >
                      Length <ArrowUpDown className="h-3 w-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                {filteredRips.map((rip) => (
                  <tr
                    key={rip.id}
                    className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors"
                  >
                    <td className="py-3 px-4 max-w-xs">
                      <button
                        type="button"
                        onClick={() => onOpenRip(rip.id)}
                        className="text-left group w-full"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100 group-hover:text-violet-500 truncate">
                            {rip.title}
                          </span>
                          {rip.is_demo && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                              Demo
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          “{rip.hook_text}”
                        </div>
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800/90 text-zinc-700 dark:text-zinc-300 text-[11px] whitespace-nowrap">
                        {rip.brand_category}
                      </span>
                    </td>
                    <td className="py-3 px-4 min-w-[150px]">
                      <BeatBar beats={rip.beats_preview} compact />
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-amber-600 dark:text-amber-400">
                      {rip.hook_score}
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-600 dark:text-zinc-300">
                      {rip.days_active}d
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-600 dark:text-zinc-300">
                      {rip.duration_sec.toFixed(1)}s
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => onOpenRip(rip.id)}
                        className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        onClick={() => onTransmuteRip(rip.id)}
                        className="px-2.5 py-1 rounded-md bg-violet-600 hover:bg-violet-500 text-white font-medium"
                      >
                        Transmute
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
