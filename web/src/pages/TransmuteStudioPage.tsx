import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Clapperboard,
  Copy,
  Download,
  FileJson,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
} from "lucide-react";
import { api } from "../api/client";
import { BEAT_COLORS } from "../components/BeatBar";
import { SafeZoneOverlay } from "../components/SafeZoneOverlay";
import type {
  BrandProfile,
  PresetsResponse,
  RipSummary,
  ScriptDetail,
  ScriptSummary,
} from "../types";
import { copyToClipboard, downloadCsv } from "../utils/csv";

interface TransmuteStudioPageProps {
  rips: RipSummary[];
  brands: BrandProfile[];
  scripts: ScriptSummary[];
  presets: PresetsResponse | null;
  initialRipId?: number | null;
  initialScriptId?: number | null;
  onRenderQueued: () => Promise<void>;
  onReload: () => Promise<void>;
}

export function TransmuteStudioPage({
  rips,
  brands,
  scripts,
  presets,
  initialRipId,
  initialScriptId,
  onRenderQueued,
  onReload,
}: TransmuteStudioPageProps) {
  const [selectedRipId, setSelectedRipId] = useState<number>(
    initialRipId || rips[0]?.id || 0
  );
  const [selectedBrandId, setSelectedBrandId] = useState<number>(brands[0]?.id || 0);
  const [angle, setAngle] = useState("Visual Proof Flip · High-Conviction UGC");
  const [toneOverride, setToneOverride] = useState("");
  const [transmuting, setTransmuting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeScriptId, setActiveScriptId] = useState<number | null>(
    initialScriptId ?? scripts[0]?.id ?? null
  );
  const [scriptDetail, setScriptDetail] = useState<ScriptDetail | null>(null);
  const [loadingScript, setLoadingScript] = useState(false);
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingScript, setDeletingScript] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Assembly controls
  const [captionStyle, setCaptionStyle] = useState("high-contrast-gold");
  const [aspectRatios, setAspectRatios] = useState<string[]>(["9:16"]);
  const [removeSilence, setRemoveSilence] = useState(true);
  const [previewAspect, setPreviewAspect] = useState("9:16");
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (initialRipId && rips.some((r) => r.id === initialRipId)) {
      setSelectedRipId(initialRipId);
    } else if (rips.length > 0 && !rips.some((r) => r.id === selectedRipId)) {
      setSelectedRipId(rips[0].id);
    } else if (rips.length === 0) {
      setSelectedRipId(0);
    }
  }, [initialRipId, rips, selectedRipId]);

  useEffect(() => {
    if (brands.length > 0 && !brands.some((b) => b.id === selectedBrandId)) {
      setSelectedBrandId(brands[0].id);
    } else if (brands.length === 0) {
      setSelectedBrandId(0);
    }
  }, [brands, selectedBrandId]);

  useEffect(() => {
    if (initialScriptId && scripts.some((s) => s.id === initialScriptId)) {
      setActiveScriptId(initialScriptId);
    } else if (scripts.length > 0 && !scripts.some((s) => s.id === activeScriptId)) {
      setActiveScriptId(scripts[0].id);
    } else if (scripts.length === 0) {
      setActiveScriptId(null);
    }
  }, [initialScriptId, scripts, activeScriptId]);

  useEffect(() => {
    setConfirmDelete(false);
    if (!activeScriptId) {
      setScriptDetail(null);
      setScriptError(null);
      return;
    }
    let cancelled = false;
    setLoadingScript(true);
    setScriptError(null);
    api
      .getScript(activeScriptId)
      .then((d) => {
        if (!cancelled) setScriptDetail(d);
      })
      .catch((err) => {
        if (!cancelled) {
          setScriptDetail(null);
          setScriptError(err instanceof Error ? err.message : "Failed to load script details");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingScript(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeScriptId]);

  const handleTransmute = async () => {
    if (!selectedRipId || !selectedBrandId) return;
    setTransmuting(true);
    setActionError(null);
    try {
      const created = await api.transmute({
        rip_id: selectedRipId,
        brand_profile_id: selectedBrandId,
        angle: angle.trim() || undefined,
        tone_override: toneOverride.trim() || undefined,
      });
      await onReload();
      setActiveScriptId(created.id);
      setScriptDetail(created);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to transmute script");
    } finally {
      setTransmuting(false);
    }
  };

  const handleDeleteScript = async () => {
    if (!scriptDetail) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeletingScript(true);
    setActionError(null);
    try {
      await api.deleteScript(scriptDetail.id);
      setConfirmDelete(false);
      setScriptDetail(null);
      setActiveScriptId(null);
      await onReload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to delete script");
    } finally {
      setDeletingScript(false);
    }
  };

  const toggleAspectRatio = (ratio: string) => {
    setAspectRatios((prev) => {
      if (prev.includes(ratio)) {
        return prev.length > 1 ? prev.filter((r) => r !== ratio) : prev;
      }
      return [...prev, ratio];
    });
    setPreviewAspect(ratio);
  };

  const handleLaunchRender = async () => {
    if (!scriptDetail) return;
    setRendering(true);
    setActionError(null);
    try {
      await api.assemble({
        script_id: scriptDetail.id,
        use_demo: true,
        caption_style: captionStyle,
        aspect_ratios: aspectRatios,
        remove_silence: removeSilence,
      });
      await onRenderQueued();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to queue render job");
    } finally {
      setRendering(false);
    }
  };

  const copyText = async (key: string, text: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1600);
    }
  };

  const activeStylePreset = useMemo(
    () => presets?.caption_styles.find((c) => c.id === captionStyle) || presets?.caption_styles[0],
    [presets, captionStyle]
  );

  const activeAspectPreset = useMemo(
    () => presets?.aspect_ratios.find((a) => a.id === previewAspect) || presets?.aspect_ratios[0],
    [presets, previewAspect]
  );

  const handleExportShotListCsv = () => {
    if (!scriptDetail) return;
    downloadCsv(
      `open-ad-ripper-script-${scriptDetail.id}-shot-list.csv`,
      ["Shot #", "Beat", "Start", "End", "Duration", "Shot Type", "Visual Action", "On-Screen Text", "Voiceover", "Seedance Prompt"],
      scriptDetail.shot_list.map((s) => [
        s.shot_index + 1,
        s.beat_type,
        s.start_sec,
        s.end_sec,
        s.duration_sec,
        s.shot_type,
        s.visual_action,
        s.on_screen_text,
        s.audio_vo,
        s.seedance_prompt,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Transmute Generator Bar */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-500 shrink-0" />
              Transmute Winning Structure into Your Brand&apos;s Script &amp; Shot List
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Preserves exact beat pacing while rewriting 100% original copy, filtering banned claims, and generating Seedance video prompts.
            </p>
          </div>
          <a
            href="/api/scripts/export.csv"
            download="open-ad-ripper-scripts.csv"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 shrink-0"
          >
            <Download className="h-3.5 w-3.5" /> Export All Scripts CSV
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">Source Ripped Ad</label>
            <select
              value={selectedRipId}
              onChange={(e) => setSelectedRipId(Number(e.target.value))}
              disabled={rips.length === 0}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
            >
              {rips.length === 0 ? (
                <option value={0}>No rips available — rip an ad first</option>
              ) : (
                rips.map((r) => (
                  <option key={r.id} value={r.id}>
                    #{r.id} · {r.title} ({r.duration_sec.toFixed(1)}s)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">Target Brand Profile</label>
            <select
              value={selectedBrandId}
              onChange={(e) => setSelectedBrandId(Number(e.target.value))}
              disabled={brands.length === 0}
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
            >
              {brands.length === 0 ? (
                <option value={0}>Create a Brand Profile first</option>
              ) : (
                brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.category})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-medium text-zinc-500 mb-1">Creative Angle</label>
            <input
              type="text"
              value={angle}
              onChange={(e) => setAngle(e.target.value)}
              placeholder="e.g. Founder Truth / Shower Proof"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="md:col-span-2 flex items-end">
            <button
              type="button"
              disabled={transmuting || !selectedRipId || !selectedBrandId}
              onClick={handleTransmute}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {transmuting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              Transmute
            </button>
          </div>
        </div>

        {actionError && (
          <div className="text-xs text-rose-700 dark:text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Tone override + Saved Scripts Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800/80">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <span className="text-[11px] font-medium text-zinc-500 shrink-0">Saved Scripts:</span>
            {scripts.length === 0 ? (
              <span className="text-[11px] text-zinc-400">None yet</span>
            ) : (
              scripts.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setActiveScriptId(sc.id)}
                  className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-colors border ${
                    activeScriptId === sc.id
                      ? "bg-violet-600/15 border-violet-500/40 text-violet-700 dark:text-violet-300"
                      : "bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
                  }`}
                >
                  {sc.brand_profile_name} · #{sc.id}
                </button>
              ))
            )}
          </div>
          <input
            type="text"
            value={toneOverride}
            onChange={(e) => setToneOverride(e.target.value)}
            placeholder="Optional tone override..."
            className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-2.5 py-1.5 text-xs text-zinc-800 dark:text-zinc-200 w-full sm:w-52 shrink-0"
          />
        </div>
      </div>

      {loadingScript && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-8 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-violet-500" /> Loading transmuted script...
        </div>
      )}

      {scriptError && !loadingScript && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{scriptError}</span>
        </div>
      )}

      {!scriptDetail && !loadingScript && !scriptError && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-12 text-center space-y-2.5">
          <Sparkles className="h-8 w-8 text-zinc-400 mx-auto" />
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            No transmuted scripts yet
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            {rips.length === 0
              ? "Rip a reference ad first in the Rip Library, then come back here to rewrite it for your brand."
              : brands.length === 0
              ? "Create a Brand Profile first, then select a ripped ad above and click Transmute."
              : "Pick a source ripped ad and target brand profile above, then click Transmute to generate an original script and shot list."}
          </p>
        </div>
      )}

      {scriptDetail && !loadingScript && (
        <>
          {/* Script Summary Header */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{scriptDetail.compliance_notes}</span>
                  {scriptDetail.is_demo && (
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                      Demo
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-base font-bold text-zinc-900 dark:text-zinc-50">
                  {scriptDetail.title}
                </h3>
                <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Brand: <strong className="text-zinc-800 dark:text-zinc-200">{scriptDetail.brand_profile_name}</strong> · Duration:{" "}
                  <span className="font-mono">{scriptDetail.total_duration_sec.toFixed(1)}s</span> · Engine:{" "}
                  <span className="font-mono">{scriptDetail.llm_engine}</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyText("full-vo", scriptDetail.full_voiceover)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  {copiedId === "full-vo" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId === "full-vo" ? "Copied VO" : "Copy Full Voiceover"}
                </button>
                <a
                  href={`/api/scripts/${scriptDetail.id}/export.json`}
                  download={`open-ad-ripper-script-${scriptDetail.id}.json`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                >
                  <FileJson className="h-3.5 w-3.5" /> JSON
                </a>
                <button
                  type="button"
                  disabled={deletingScript}
                  onClick={handleDeleteScript}
                  onBlur={() => setConfirmDelete(false)}
                  title={confirmDelete ? "Click again to confirm delete" : "Delete script"}
                  className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    confirmDelete
                      ? "bg-rose-600 text-white"
                      : "border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-rose-500 hover:bg-rose-500/10"
                  }`}
                >
                  {deletingScript ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : confirmDelete ? (
                    "Confirm Delete?"
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Side-by-Side Original Beat vs Rewritten Beat */}
            <div className="space-y-3">
              {scriptDetail.beats_json.map((beat, idx) => {
                const orig = scriptDetail.original_beats[idx];
                const meta = BEAT_COLORS[beat.beat_type] || BEAT_COLORS.proof;
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 lg:grid-cols-2 gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800/90 bg-zinc-50/70 dark:bg-[#0a0a0b] p-4"
                  >
                    {/* Left: Original Structure */}
                    <div className="space-y-1.5 lg:border-r lg:border-zinc-200 lg:dark:border-zinc-800/80 lg:pr-4">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase text-zinc-950 ${meta.bg}`}>
                            {meta.label}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500">
                            {beat.start_sec.toFixed(1)}s → {beat.end_sec.toFixed(1)}s ({beat.duration_sec.toFixed(1)}s)
                          </span>
                        </div>
                        <span className="text-[10px] uppercase tracking-wider text-zinc-400">
                          Reference Structure
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                        OST: {beat.original_on_screen || orig?.on_screen_text || "—"}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                        {beat.original_spoken || orig?.spoken_text || "—"}
                      </p>
                    </div>

                    {/* Right: Rewritten Brand Copy */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                          Rewritten for {scriptDetail.brand_profile_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(`beat-${idx}`, beat.rewritten_spoken)}
                          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-violet-500"
                        >
                          {copiedId === `beat-${idx}` ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          {copiedId === `beat-${idx}` ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <div className="text-xs font-bold text-zinc-900 dark:text-amber-300">
                        OST: {beat.rewritten_on_screen}
                      </div>
                      <p className="text-xs text-zinc-900 dark:text-zinc-100 leading-relaxed font-medium">
                        {beat.rewritten_spoken}
                      </p>
                      {beat.rationale && (
                        <p className="text-[11px] text-zinc-500 italic">{beat.rationale}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Shot List & Seedance Prompts */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Video className="h-4 w-4 text-violet-500" />
                  Production Shot List &amp; Seedance Video Prompts
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Hand directly to UGC creators or paste prompts into your AI B-roll video generator.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportShotListCsv}
                disabled={scriptDetail.shot_list.length === 0}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40 shrink-0"
              >
                <Download className="h-3.5 w-3.5" /> Export Shot List CSV
              </button>
            </div>

            {scriptDetail.shot_list.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                No shots generated for this script.
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                {scriptDetail.shot_list.map((shot) => {
                  const meta = BEAT_COLORS[shot.beat_type] || BEAT_COLORS.proof;
                  return (
                    <div key={shot.id} className="p-4 space-y-2.5 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/30">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-zinc-400">
                            SHOT 0{shot.shot_index + 1}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase text-zinc-950 ${meta.bg}`}>
                            {meta.label}
                          </span>
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {shot.shot_type}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500">
                            {shot.start_sec.toFixed(1)}s–{shot.end_sec.toFixed(1)}s ({shot.duration_sec.toFixed(1)}s)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(`seedance-${shot.id}`, shot.seedance_prompt)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/10 border border-violet-500/30 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 text-xs font-medium"
                        >
                          {copiedId === `seedance-${shot.id}` ? (
                            <Check className="h-3 w-3 text-emerald-500" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedId === `seedance-${shot.id}` ? "Copied Prompt" : "Copy Seedance Prompt"}
                        </button>
                      </div>
                      <p className="text-xs text-zinc-700 dark:text-zinc-300">{shot.visual_action}</p>
                      <div className="rounded-lg bg-zinc-100 dark:bg-[#0a0a0b] border border-zinc-200 dark:border-zinc-800 p-3 font-mono text-[11px] text-zinc-700 dark:text-zinc-300 leading-relaxed break-words">
                        <span className="text-violet-600 dark:text-violet-400 font-semibold">PROMPT: </span>
                        {shot.seedance_prompt}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Send to Auto-Edit & MoviePy Assembler */}
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-8 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                    <Clapperboard className="h-4 w-4 text-violet-500" />
                    Step 3 · Auto-Edit &amp; MoviePy v2 Caption Assembly
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Cuts dead-air silences via auto-editor / FFmpeg silencedetect, burns word-highlighted captions inside safe zones, and exports multi-aspect MP4s.
                  </p>
                </div>

                {/* Caption Style Selector */}
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
                    Caption Style Preset
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(presets?.caption_styles || []).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setCaptionStyle(st.id)}
                        className={`text-left p-3 rounded-lg border transition-all ${
                          captionStyle === st.id
                            ? "border-violet-500 bg-violet-500/10"
                            : "border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] hover:border-zinc-400 dark:hover:border-zinc-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {st.name}
                          </span>
                          <span
                            className="h-3 w-3 rounded-full border border-zinc-400/40"
                            style={{ backgroundColor: st.highlight_color }}
                          />
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-1 line-clamp-2">{st.description}</p>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Aspect Ratios & Silence Removal */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Export Aspect Ratios
                    </span>
                    <div className="flex items-center gap-2">
                      {(presets?.aspect_ratios || []).map((ar) => {
                        const checked = aspectRatios.includes(ar.id);
                        return (
                          <button
                            key={ar.id}
                            type="button"
                            onClick={() => toggleAspectRatio(ar.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors ${
                              checked
                                ? "bg-violet-600 text-white border-violet-500"
                                : "bg-zinc-50 dark:bg-[#0a0a0b] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800"
                            }`}
                          >
                            {ar.id}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeSilence}
                      onChange={(e) => setRemoveSilence(e.target.checked)}
                      className="rounded border-zinc-400 dark:border-zinc-700 text-violet-600 focus:ring-violet-500"
                    />
                    <span>Auto-cut silences (auto-editor / FFmpeg)</span>
                  </label>
                </div>

                <button
                  type="button"
                  disabled={rendering}
                  onClick={handleLaunchRender}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold shadow-lg shadow-violet-500/20 disabled:opacity-50"
                >
                  {rendering ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}
                  {rendering ? "Queueing MoviePy Render..." : "Assemble & Render MP4"}
                </button>
              </div>

              {/* Safe Zone Live Visualizer */}
              <div className="lg:col-span-4 flex flex-col items-center justify-center border-t lg:border-t-0 lg:border-l border-zinc-200 dark:border-zinc-800 pt-5 lg:pt-0 lg:pl-5">
                {activeAspectPreset && (
                  <SafeZoneOverlay
                    preset={activeAspectPreset}
                    captionPreview={scriptDetail.beats_json[0]?.rewritten_on_screen || "STOP OVERPAYING"}
                    highlightColor={activeStylePreset?.highlight_color || "#F59E0B"}
                  />
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
