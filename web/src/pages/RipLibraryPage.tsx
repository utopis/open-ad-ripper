import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpDown,
  Download,
  Film,
  Flame,
  LayoutGrid,
  Loader2,
  Play,
  Scissors,
  Search,
  Sparkles,
  Table2,
  Trash2,
} from "lucide-react";
import { api } from "../api/client";
import { BeatBar } from "../components/BeatBar";
import type { RipSummary } from "../types";
import { downloadCsv } from "../utils/csv";

interface RipLibraryPageProps {
  rips: RipSummary[];
  onOpenRip: (ripId: number) => void;
  onTransmuteRip: (ripId: number) => void;
  onReload: () => Promise<void>;
}

export function RipLibraryPage({
  rips,
  onOpenRip,
  onTransmuteRip,
  onReload,
}: RipLibraryPageProps) {
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"hook_score" | "days_active" | "duration_sec" | "created_at">("hook_score");
  const [sortAsc, setSortAsc] = useState(false);

  const [newUrl, setNewUrl] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newCat, setNewCat] = useState("Waterproof Jewelry");
  const [ripping, setRipping] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(rips.map((r) => r.brand_category))).sort(),
    [rips]
  );
  const platforms = useMemo(
    () => Array.from(new Set(rips.map((r) => r.source_platform))).sort(),
    [rips]
  );

  const hasActiveFilters = Boolean(search.trim() || categoryFilter !== "all" || platformFilter !== "all");

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list = rips.filter((r) => {
      if (categoryFilter !== "all" && r.brand_category !== categoryFilter) return false;
      if (platformFilter !== "all" && r.source_platform !== platformFilter) return false;
      if (needle) {
        return (
          r.title.toLowerCase().includes(needle) ||
          r.hook_text.toLowerCase().includes(needle) ||
          r.advertiser_name.toLowerCase().includes(needle) ||
          r.brand_category.toLowerCase().includes(needle)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "created_at") {
        const d = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        return sortAsc ? d : -d;
      }
      const d = Number(a[sortBy]) - Number(b[sortBy]);
      return sortAsc ? d : -d;
    });
  }, [rips, search, categoryFilter, platformFilter, sortBy, sortAsc]);

  const toggleTableSort = (field: "hook_score" | "days_active" | "duration_sec") => {
    if (sortBy === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortBy(field);
      setSortAsc(false);
    }
  };

  const handleRip = async (synthetic: boolean) => {
    setError(null);
    if (!synthetic && !newUrl.trim()) {
      setError("Paste an ad URL or click the Play icon to run the synthetic local pipeline.");
      return;
    }
    setRipping(true);
    try {
      const target = synthetic
        ? `demo://synthetic-${Date.now().toString().slice(-4)}`
        : newUrl.trim();
      const created = await api.createRip({
        url: target,
        title: newTitle.trim() || undefined,
        brand_category: newCat,
        use_demo_synthetic: synthetic,
      });
      setNewUrl("");
      setNewTitle("");
      await onReload();
      onOpenRip(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to rip ad");
    } finally {
      setRipping(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setDeletingId(id);
    setError(null);
    try {
      await api.deleteRip(id);
      setConfirmDeleteId(null);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete rip");
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      "open-ad-ripper-library.csv",
      ["ID", "Title", "Advertiser", "Category", "Platform", "Hook Score", "Days Active", "Spend Tier", "Duration (s)", "Scenes", "Beats", "Demo", "Hook Text", "URL"],
      filtered.map((r) => [
        r.id,
        r.title,
        r.advertiser_name,
        r.brand_category,
        r.source_platform,
        r.hook_score,
        r.days_active,
        r.est_spend_tier,
        r.duration_sec,
        r.scene_count,
        r.beat_count,
        r.is_demo ? "demo" : "live",
        r.hook_text,
        r.source_url,
      ])
    );
  };

  const clearFilters = () => {
    setSearch("");
    setCategoryFilter("all");
    setPlatformFilter("all");
  };

  return (
    <div className="space-y-5">
      {/* Rip New Ad Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleRip(false);
        }}
        className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
            placeholder="Paste ad URL (TikTok, Reels, Meta Ad Library, YouTube, or local MP4 path)"
            className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="Optional label (e.g. Competitor Shower Hook)"
            className="lg:col-span-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            aria-label="Category"
            className="lg:col-span-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-sm text-zinc-800 dark:text-zinc-200 focus:outline-none focus:border-violet-500"
          >
            <option>Waterproof Jewelry</option>
            <option>Clinical Skincare</option>
            <option>Beauty &amp; Cosmetics</option>
            <option>Supplements &amp; Wellness</option>
            <option>Beauty &amp; Haircare</option>
          </select>
          <div className="lg:col-span-2 flex gap-2">
            <button
              type="submit"
              disabled={ripping}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {ripping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Scissors className="h-3.5 w-3.5" />}
              Rip
            </button>
            <button
              type="button"
              disabled={ripping}
              onClick={() => handleRip(true)}
              title="Generate synthetic 9:16 multi-scene MP4 & run real PySceneDetect locally"
              aria-label="Run synthetic local pipeline"
              className="inline-flex items-center justify-center px-3 py-2 rounded-lg border border-violet-500/40 bg-violet-500/10 text-violet-600 dark:text-violet-300 hover:bg-violet-500/20 text-xs font-semibold disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
        {error && (
          <div className="mt-2.5 text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {/* Filter & Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:flex-none min-w-[180px]">
            <Search className="h-3.5 w-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hooks, brands..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={platformFilter}
            onChange={(e) => setPlatformFilter(e.target.value)}
            aria-label="Filter by platform"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <option value="all">All Platforms</option>
            {platforms.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort rips"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <option value="hook_score">Sort: Hook Score</option>
            <option value="days_active">Sort: Days Active</option>
            <option value="duration_sec">Sort: Duration</option>
            <option value="created_at">Sort: Newest</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-violet-600 dark:text-violet-400 hover:bg-violet-500/10"
            >
              Reset ({filtered.length}/{rips.length})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-[#111114]">
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                viewMode === "cards"
                  ? "bg-violet-600 text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`px-2.5 py-1.5 text-xs flex items-center gap-1 ${
                viewMode === "table"
                  ? "bg-violet-600 text-white"
                  : "text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" /> Table
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-12 text-center space-y-2.5">
          <Film className="h-8 w-8 text-zinc-400 mx-auto" />
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {hasActiveFilters ? "No ripped ads match your filters" : "Your Rip Library is empty"}
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            {hasActiveFilters
              ? "Adjust your search or category/platform filters to see matching ads."
              : "Paste a reference ad URL above or click the Play button to run the local PySceneDetect pipeline."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              Clear filters
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleRip(true)}
              disabled={ripping}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" /> Run Synthetic Local Pipeline
            </button>
          )}
        </div>
      ) : viewMode === "cards" ? (
        /* Cards Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((rip) => (
            <div
              key={rip.id}
              className="group rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-white dark:bg-[#111114] overflow-hidden flex flex-col justify-between hover:border-violet-500/50 transition-all"
            >
              <div>
                {/* Scene Thumbnail Strip */}
                <button
                  type="button"
                  onClick={() => onOpenRip(rip.id)}
                  className="w-full grid grid-cols-5 gap-0.5 bg-zinc-950 h-32 overflow-hidden relative"
                >
                  {(rip.scene_thumbnails.length > 0
                    ? rip.scene_thumbnails
                    : [rip.thumbnail_url || ""]
                  )
                    .slice(0, 5)
                    .map((thumb, idx) => (
                      <div key={idx} className="h-full w-full bg-zinc-900 overflow-hidden">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={`Scene ${idx + 1}`}
                            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <div className="h-full w-full bg-zinc-800" />
                        )}
                      </div>
                    ))}
                  <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1">
                    <span className="px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-semibold text-zinc-100 border border-white/10">
                      {rip.source_platform}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-black/75 backdrop-blur-sm text-[10px] font-mono text-zinc-200 border border-white/10">
                      {rip.duration_sec.toFixed(1)}s · {rip.scene_count} cuts
                    </span>
                    {rip.is_demo && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/90 text-zinc-950 text-[9px] font-bold uppercase">
                        DEMO
                      </span>
                    )}
                  </div>
                  <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-amber-500/90 text-zinc-950 text-[10px] font-bold flex items-center gap-0.5">
                    <Flame className="h-3 w-3" /> {rip.hook_score}
                  </div>
                </button>

                <div className="p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="font-medium text-violet-600 dark:text-violet-400 truncate">
                        {rip.brand_category}
                      </span>
                      <span className="font-mono shrink-0">
                        {rip.days_active}d active · {rip.est_spend_tier}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenRip(rip.id)}
                      className="mt-1 text-left text-sm font-semibold text-zinc-900 dark:text-zinc-50 hover:text-violet-500 line-clamp-1"
                    >
                      {rip.title}
                    </button>
                  </div>

                  {/* Hook Quote */}
                  <div className="rounded-lg bg-zinc-50 dark:bg-[#0a0a0b] border border-zinc-200/80 dark:border-zinc-800/80 px-3 py-2">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      0–3s Opening Hook
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-700 dark:text-zinc-300 line-clamp-2 leading-relaxed">
                      “{rip.hook_text}”
                    </p>
                  </div>

                  {/* Beat Bar */}
                  <BeatBar beats={rip.beats_preview} compact />
                </div>
              </div>

              <div className="px-4 py-3 border-t border-zinc-200 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-[#0d0d10] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onOpenRip(rip.id)}
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-violet-500"
                >
                  Inspect Timeline →
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTransmuteRip(rip.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                  >
                    <Sparkles className="h-3 w-3" />
                    Transmute
                  </button>
                  <button
                    type="button"
                    disabled={deletingId === rip.id}
                    onClick={() => handleDelete(rip.id)}
                    onBlur={() => {
                      if (confirmDeleteId === rip.id) setConfirmDeleteId(null);
                    }}
                    title={confirmDeleteId === rip.id ? "Click again to confirm delete" : "Delete rip"}
                    className={`p-1.5 rounded-lg transition-colors text-xs font-semibold ${
                      confirmDeleteId === rip.id
                        ? "bg-rose-600 text-white px-2"
                        : "text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                    }`}
                  >
                    {deletingId === rip.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : confirmDeleteId === rip.id ? (
                      "Confirm?"
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Sortable Table View */
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 dark:bg-[#0d0d10] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="py-3 px-4 font-semibold">Creative</th>
                <th className="py-3 px-4 font-semibold">Advertiser</th>
                <th className="py-3 px-4 font-semibold">Category</th>
                <th className="py-3 px-4 font-semibold">Platform</th>
                <th className="py-3 px-4 font-semibold">
                  <button type="button" onClick={() => toggleTableSort("hook_score")} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100">
                    Hook <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">
                  <button type="button" onClick={() => toggleTableSort("days_active")} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100">
                    Days <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">
                  <button type="button" onClick={() => toggleTableSort("duration_sec")} className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100">
                    Dur <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50">
                  <td className="py-3 px-4 max-w-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenRip(r.id)}
                        className="font-semibold text-zinc-900 dark:text-zinc-100 hover:text-violet-500 text-left truncate"
                      >
                        {r.title}
                      </button>
                      {r.is_demo && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Demo
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300">{r.advertiser_name}</td>
                  <td className="py-3 px-4 text-zinc-600 dark:text-zinc-300">{r.brand_category}</td>
                  <td className="py-3 px-4 text-zinc-500">{r.source_platform}</td>
                  <td className="py-3 px-4 font-mono font-bold text-amber-600 dark:text-amber-400">{r.hook_score}</td>
                  <td className="py-3 px-4 font-mono">{r.days_active}d</td>
                  <td className="py-3 px-4 font-mono">{r.duration_sec.toFixed(1)}s</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onOpenRip(r.id)}
                        className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        onClick={() => onTransmuteRip(r.id)}
                        className="px-2 py-1 rounded bg-violet-600 hover:bg-violet-500 text-white font-medium"
                      >
                        Transmute
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === r.id}
                        onClick={() => handleDelete(r.id)}
                        onBlur={() => {
                          if (confirmDeleteId === r.id) setConfirmDeleteId(null);
                        }}
                        title={confirmDeleteId === r.id ? "Click again to confirm delete" : "Delete rip"}
                        className={`p-1 rounded transition-colors ${
                          confirmDeleteId === r.id
                            ? "bg-rose-600 text-white px-2 font-semibold"
                            : "text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                        }`}
                      >
                        {confirmDeleteId === r.id ? "Confirm?" : <Trash2 className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
