import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  Clock,
  Download,
  Eye,
  Loader2,
  Play,
  Scissors,
  Trash2,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import type { RenderJob, ScriptSummary } from "../types";
import { downloadCsv, formatBytes } from "../utils/csv";

interface RenderQueuePageProps {
  jobs: RenderJob[];
  scripts: ScriptSummary[];
  onReload: () => Promise<void>;
  onPollRenders: () => Promise<void>;
}

export function RenderQueuePage({ jobs, scripts, onReload, onPollRenders }: RenderQueuePageProps) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [launching, setLaunching] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const hasActiveJob = useMemo(
    () => jobs.some((j) => j.status === "queued" || j.status === "processing"),
    [jobs]
  );

  // Lightweight background poll every 2 seconds while any job is rendering
  useEffect(() => {
    if (!hasActiveJob) return;
    const timer = setInterval(() => {
      onPollRenders();
    }, 2000);
    return () => clearInterval(timer);
  }, [hasActiveJob, onPollRenders]);

  const filtered = useMemo(
    () => (statusFilter === "all" ? jobs : jobs.filter((j) => j.status === statusFilter)),
    [jobs, statusFilter]
  );

  const handleQuickDemoRender = async () => {
    const firstScript = scripts[0];
    if (!firstScript) return;
    setLaunching(true);
    setError(null);
    try {
      await api.assemble({
        script_id: firstScript.id,
        use_demo: true,
        caption_style: "obsidian-violet",
        aspect_ratios: ["9:16"],
        remove_silence: true,
      });
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch render job");
    } finally {
      setLaunching(false);
    }
  };

  const handleDeleteJob = async (jobId: number) => {
    if (confirmDeleteId !== jobId) {
      setConfirmDeleteId(jobId);
      return;
    }
    setDeletingId(jobId);
    setError(null);
    try {
      await api.deleteRender(jobId);
      setConfirmDeleteId(null);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete render job");
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      "open-ad-ripper-renders.csv",
      ["Job ID", "Script", "Brand", "Status", "Progress", "Caption Style", "Aspects", "Silence Cut (s)", "Engine", "Outputs", "Demo"],
      filtered.map((j) => [
        j.id,
        j.script_title || "",
        j.brand_profile_name || "",
        j.status,
        `${j.progress_pct}%`,
        j.caption_style,
        j.aspect_ratios.join("|"),
        j.silence_removed_sec,
        j.silence_engine,
        j.output_files.length,
        j.is_demo ? "demo" : "live",
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter render status"
            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-700 dark:text-zinc-200"
          >
            <option value="all">All Statuses ({jobs.length})</option>
            <option value="completed">Completed</option>
            <option value="processing">Processing</option>
            <option value="queued">Queued</option>
            <option value="failed">Failed</option>
          </select>

          <button
            type="button"
            onClick={() => setShowSafeZone(!showSafeZone)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium ${
              showSafeZone
                ? "border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300"
                : "border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-zinc-600 dark:text-zinc-300"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Safe-Zone Guides {showSafeZone ? "ON" : "OFF"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={launching || scripts.length === 0}
            onClick={handleQuickDemoRender}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50"
          >
            {launching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Render Demo 9:16 Now
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-12 text-center space-y-2.5">
          <Clapperboard className="h-8 w-8 text-zinc-400 mx-auto" />
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {statusFilter !== "all" ? `No ${statusFilter} render jobs` : "No render jobs yet"}
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            {statusFilter !== "all"
              ? "Switch the status filter back to All Statuses to inspect other render jobs."
              : scripts.length > 0
              ? "Click \"Render Demo 9:16 Now\" above or queue a multi-aspect export from Transmute Studio."
              : "Transmute a script in Transmute Studio first, then assemble your 9:16 / 4:5 / 1:1 MP4 renders."}
          </p>
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="mt-2 px-3.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-violet-600 dark:text-violet-400"
            >
              Show all statuses
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Render Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.map((job) => (
              <div
                key={job.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-zinc-400">JOB #{job.id}</span>
                      <StatusBadge status={job.status} />
                      {job.is_demo && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Demo
                        </span>
                      )}
                      {job.brand_profile_name && (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                          {job.brand_profile_name}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {job.script_title || `Script #${job.script_id}`}
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">{job.stage}</p>
                  </div>
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 font-mono text-xs text-zinc-500 shrink-0">
                    <div>{job.caption_style}</div>
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <Scissors className="h-3 w-3" /> {job.silence_removed_sec.toFixed(1)}s cut ({job.silence_engine})
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === job.id}
                      onClick={() => handleDeleteJob(job.id)}
                      onBlur={() => {
                        if (confirmDeleteId === job.id) setConfirmDeleteId(null);
                      }}
                      title={confirmDeleteId === job.id ? "Click again to confirm delete" : "Delete render job"}
                      className={`mt-1 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-sans font-semibold transition-colors ${
                        confirmDeleteId === job.id
                          ? "bg-rose-600 text-white"
                          : "text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                      }`}
                    >
                      {deletingId === job.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : confirmDeleteId === job.id ? (
                        "Confirm?"
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2 rounded-full bg-zinc-200 dark:bg-zinc-900 overflow-hidden">
                  <div
                    style={{ width: `${job.progress_pct}%` }}
                    className={`h-full transition-all duration-300 ${
                      job.status === "failed"
                        ? "bg-rose-500"
                        : job.status === "completed"
                        ? "bg-emerald-500"
                        : "bg-violet-500"
                    }`}
                  />
                </div>

                {job.error_message && (
                  <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5">
                    {job.error_message}
                  </div>
                )}

                {/* Rendered Video Previews & Downloads */}
                {job.output_files.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {job.output_files.map((file) => (
                      <div
                        key={file.aspect_ratio}
                        className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] p-3 space-y-2.5"
                      >
                        <div className="relative rounded-md overflow-hidden bg-black flex items-center justify-center max-h-64">
                          <video
                            controls
                            src={file.url}
                            className="max-h-64 w-auto object-contain"
                          />
                          {showSafeZone && (
                            <div className="pointer-events-none absolute inset-0">
                              {file.aspect_ratio === "9:16" ? (
                                <>
                                  <div className="absolute top-0 inset-x-0 h-[14%] border-b border-dashed border-rose-400/70 bg-rose-500/10" />
                                  <div className="absolute bottom-0 inset-x-0 h-[22%] border-t border-dashed border-rose-400/70 bg-rose-500/10" />
                                  <div className="absolute right-0 top-[14%] bottom-[22%] w-[16%] border-l border-dashed border-rose-400/60 bg-rose-500/10" />
                                </>
                              ) : (
                                <>
                                  <div className="absolute top-0 inset-x-0 h-[8%] border-b border-dashed border-rose-400/70 bg-rose-500/10" />
                                  <div className="absolute bottom-0 inset-x-0 h-[12%] border-t border-dashed border-rose-400/70 bg-rose-500/10" />
                                </>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="font-mono text-zinc-500">
                            <strong className="text-zinc-900 dark:text-zinc-100">{file.aspect_ratio}</strong> ·{" "}
                            {file.width}×{file.height} · {file.duration_sec}s · {formatBytes(file.size_bytes)}
                          </div>
                        </div>
                        <a
                          href={`/api/render/${job.id}/download?aspect_ratio=${encodeURIComponent(file.aspect_ratio)}`}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
                        >
                          <Download className="h-3.5 w-3.5" /> Download {file.aspect_ratio} MP4
                        </a>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Summary Table */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-x-auto">
            <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Clapperboard className="h-4 w-4 text-violet-500" />
                Render Jobs Log
              </h3>
              <button
                type="button"
                onClick={handleExportCsv}
                className="text-xs text-zinc-500 hover:text-violet-500 inline-flex items-center gap-1"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-[#0d0d10] text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-2.5 px-4">Job</th>
                  <th className="py-2.5 px-4">Script</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Caption Style</th>
                  <th className="py-2.5 px-4">Aspects</th>
                  <th className="py-2.5 px-4">Silence Cut</th>
                  <th className="py-2.5 px-4 text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                {filtered.map((j) => (
                  <tr key={j.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/40">
                    <td className="py-2.5 px-4 font-mono">#{j.id}</td>
                    <td className="py-2.5 px-4 font-medium text-zinc-900 dark:text-zinc-100">{j.script_title}</td>
                    <td className="py-2.5 px-4"><StatusBadge status={j.status} /></td>
                    <td className="py-2.5 px-4 font-mono">{j.caption_style}</td>
                    <td className="py-2.5 px-4 font-mono">{j.aspect_ratios.join(", ")}</td>
                    <td className="py-2.5 px-4 font-mono text-emerald-600 dark:text-emerald-400">{j.silence_removed_sec.toFixed(1)}s</td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {j.output_files[0] ? (
                        <a
                          href={`/api/render/${j.id}/download?aspect_ratio=${encodeURIComponent(j.output_files[0].aspect_ratio)}`}
                          className="text-violet-600 dark:text-violet-400 hover:underline font-medium"
                        >
                          MP4 ↓
                        </a>
                      ) : (
                        <span className="text-zinc-500">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: RenderJob["status"] }) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
        <CheckCircle2 className="h-3 w-3" /> Completed
      </span>
    );
  }
  if (status === "processing") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30">
        <Loader2 className="h-3 w-3 animate-spin" /> Rendering
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-400 border border-rose-500/30">
        <XCircle className="h-3 w-3" /> Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
      <Clock className="h-3 w-3" /> Queued
    </span>
  );
}
