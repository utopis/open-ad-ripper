import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  FileJson,
  Flame,
  Layers,
  Sparkles,
} from "lucide-react";
import { BEAT_COLORS, BeatBar } from "../components/BeatBar";
import type { RipDetail } from "../types";
import { copyToClipboard, downloadCsv } from "../utils/csv";

interface RipDetailPageProps {
  rip: RipDetail | null;
  onBack: () => void;
  onTransmute: (ripId: number) => void;
  onOpenScript?: (scriptId: number) => void;
}

export function RipDetailPage({ rip, onBack, onTransmute, onOpenScript }: RipDetailPageProps) {
  const [selectedBeatIdx, setSelectedBeatIdx] = useState<number | null>(0);
  const [copiedTranscript, setCopiedTranscript] = useState(false);

  useEffect(() => {
    setSelectedBeatIdx(rip && rip.beats.length > 0 ? 0 : null);
  }, [rip?.id, rip?.beats.length]);

  const selectedBeat = useMemo(() => {
    if (!rip || selectedBeatIdx === null) return null;
    return rip.beats[selectedBeatIdx] ?? null;
  }, [rip, selectedBeatIdx]);

  if (!rip) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-10 text-center space-y-3">
        <Layers className="h-8 w-8 text-zinc-400 mx-auto" />
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
          No ripped ad selected
        </p>
        <p className="text-xs text-zinc-500">
          Select a ripped ad from the Rip Library to inspect its scene timeline and word timings.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Go to Rip Library
        </button>
      </div>
    );
  }

  const handleCopyTranscript = async () => {
    const ok = await copyToClipboard(rip.transcript_text);
    if (ok) {
      setCopiedTranscript(true);
      setTimeout(() => setCopiedTranscript(false), 1800);
    }
  };

  const handleExportBeatsCsv = () => {
    downloadCsv(
      `open-ad-ripper-rip-${rip.id}-beats.csv`,
      ["Beat #", "Type", "Start (s)", "End (s)", "Duration (s)", "On-Screen Text", "Spoken Text", "Visual Direction", "Pacing Notes"],
      rip.beats.map((b) => [
        b.beat_index + 1,
        b.beat_type,
        b.start_sec,
        b.end_sec,
        b.duration_sec,
        b.on_screen_text,
        b.spoken_text,
        b.visual_direction,
        b.pacing_notes,
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-violet-500"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Rip Library
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              {rip.title}
            </h2>
            {rip.is_demo && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                Demo Data
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">{rip.advertiser_name}</span>
            <span>·</span>
            <span>{rip.source_platform}</span>
            <span>·</span>
            <span>{rip.brand_category}</span>
            <span>·</span>
            <span className="font-mono">{rip.duration_sec.toFixed(1)}s ({rip.width}×{rip.height})</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
              <Flame className="h-3.5 w-3.5" /> Hook Score {rip.hook_score}/100
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportBeatsCsv}
            disabled={rip.beats.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Beats CSV
          </button>
          <a
            href={`/api/rips/${rip.id}/export.json`}
            download={`open-ad-ripper-rip-${rip.id}.json`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900"
          >
            <FileJson className="h-3.5 w-3.5" /> Export JSON
          </a>
          <button
            type="button"
            onClick={() => onTransmute(rip.id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shadow-sm"
          >
            <Sparkles className="h-3.5 w-3.5" /> Transmute for My Brand →
          </button>
        </div>
      </div>

      {/* Beat Timeline + Scene Filmstrip */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-violet-500" />
              Beat Timeline &amp; PySceneDetect Cut Filmstrip
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Click any beat band below to highlight synchronized word timings and visual direction.
            </p>
          </div>
          <div className="text-[11px] font-mono text-zinc-500">
            Transcript: {rip.transcript_engine} · LLM: {rip.llm_engine}
          </div>
        </div>

        {rip.beats.length > 0 ? (
          <BeatBar
            beats={rip.beats}
            selectedIndex={selectedBeatIdx}
            onSelect={(idx) => setSelectedBeatIdx(idx === selectedBeatIdx ? null : idx)}
          />
        ) : (
          <div className="text-xs text-zinc-500 py-3">No beats extracted for this rip.</div>
        )}

        {/* Scene Thumbnails Grid */}
        {rip.scenes.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {rip.scenes.map((sc, idx) => {
              const matchingBeat = rip.beats[idx];
              const isActive = selectedBeatIdx === idx;
              const beatMeta = matchingBeat ? BEAT_COLORS[matchingBeat.beat_type] : null;

              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedBeatIdx(idx)}
                  className={`text-left rounded-xl overflow-hidden border transition-all bg-zinc-50 dark:bg-[#0a0a0b] ${
                    isActive
                      ? "border-violet-500 ring-2 ring-violet-500/25"
                      : "border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-700"
                  }`}
                >
                  <div className="aspect-[9/12] bg-zinc-950 relative overflow-hidden">
                    {sc.thumbnail_url ? (
                      <img
                        src={sc.thumbnail_url}
                        alt={`Scene ${sc.scene_index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div
                        className="w-full h-full"
                        style={{ backgroundColor: sc.dominant_color }}
                      />
                    )}
                    <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-zinc-100">
                      S{sc.scene_index + 1} · {sc.start_sec.toFixed(1)}–{sc.end_sec.toFixed(1)}s
                    </div>
                    {beatMeta && (
                      <div
                        className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase text-zinc-950 ${beatMeta.bg}`}
                      >
                        {beatMeta.label}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-[11px] text-zinc-600 dark:text-zinc-300 line-clamp-2 leading-snug">
                      {sc.visual_summary}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
            No scenes detected for this creative.
          </div>
        )}
      </div>

      {/* Word-Level Transcript + Optional Source Video */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Clock className="h-4 w-4 text-emerald-500" />
                Word-Level Timestamped Transcript ({rip.words.length} words)
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Hover any word for exact start/end seconds; active beat words highlight in violet.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyTranscript}
              disabled={!rip.transcript_text}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
            >
              {copiedTranscript ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedTranscript ? "Copied" : "Copy Text"}
            </button>
          </div>

          {rip.words.length > 0 ? (
            <div className="flex flex-wrap gap-1.5 pt-1 leading-relaxed">
              {rip.words.map((w) => {
                const inSelectedBeat =
                  selectedBeat !== null &&
                  w.start_sec >= selectedBeat.start_sec - 0.1 &&
                  w.start_sec <= selectedBeat.end_sec + 0.05;
                return (
                  <span
                    key={w.id}
                    title={`${w.start_sec.toFixed(2)}s – ${w.end_sec.toFixed(2)}s (conf ${Math.round(w.confidence * 100)}%)`}
                    className={`inline-flex items-baseline gap-1 px-2 py-0.5 rounded-md text-xs border transition-colors ${
                      inSelectedBeat
                        ? "bg-violet-500/15 border-violet-500/40 text-violet-900 dark:text-violet-200 font-medium"
                        : "bg-zinc-50 dark:bg-[#0a0a0b] border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    <span>{w.text}</span>
                    <span className="text-[9px] font-mono text-zinc-400">
                      {w.start_sec.toFixed(1)}s
                    </span>
                  </span>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center text-xs text-zinc-500">
              No timestamped words available for this rip.
            </div>
          )}
        </div>

        {/* Source Preview Card */}
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Reference Asset Preview
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Structural study only — replace with original brand footage in Assemble.
            </p>
          </div>
          {rip.video_url ? (
            <video
              controls
              src={rip.video_url}
              className="w-full max-h-72 rounded-lg bg-black border border-zinc-200 dark:border-zinc-800 object-contain"
            />
          ) : (
            <div className="h-52 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 flex items-center justify-center text-xs text-zinc-500">
              No local MP4 stored
            </div>
          )}
          <div className="text-[11px] font-mono text-zinc-500 truncate" title={rip.source_url}>
            Source: {rip.source_url}
          </div>
        </div>
      </div>

      {/* Existing Transmuted Scripts for This Rip */}
      {rip.scripts && rip.scripts.length > 0 && (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-violet-500" />
            Transmuted Scripts Derived From This Rip ({rip.scripts.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rip.scripts.map((sc) => (
              <div
                key={sc.id}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0a0a0b] p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {sc.title}
                  </div>
                  <div className="text-[11px] text-zinc-500 mt-0.5">
                    {sc.brand_profile_name} · {sc.shot_count} shots · {sc.render_count} renders
                  </div>
                </div>
                {onOpenScript && (
                  <button
                    type="button"
                    onClick={() => onOpenScript(sc.id)}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 text-violet-700 dark:text-violet-300 hover:bg-violet-500/20 text-xs font-semibold"
                  >
                    Open →
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Beat Breakdown Table */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Structured Beat Sheet ({rip.beats.length} beats)
          </h3>
          <button
            type="button"
            onClick={handleExportBeatsCsv}
            disabled={rip.beats.length === 0}
            className="inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-300 hover:text-violet-500 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
        </div>
        {rip.beats.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            No beats available for this rip.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-[#0d0d10] text-zinc-500 dark:text-zinc-400 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3 px-4 font-semibold">Beat</th>
                  <th className="py-3 px-4 font-semibold">Timing</th>
                  <th className="py-3 px-4 font-semibold">On-Screen Text</th>
                  <th className="py-3 px-4 font-semibold">Spoken Copy</th>
                  <th className="py-3 px-4 font-semibold">Visual &amp; Pacing Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800/80">
                {rip.beats.map((b, idx) => {
                  const meta = BEAT_COLORS[b.beat_type] || BEAT_COLORS.proof;
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBeatIdx(idx)}
                      className={`cursor-pointer transition-colors ${
                        selectedBeatIdx === idx
                          ? "bg-violet-500/8 dark:bg-violet-500/10"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                      }`}
                    >
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase text-zinc-950 ${meta.bg}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono whitespace-nowrap text-zinc-600 dark:text-zinc-300">
                        {b.start_sec.toFixed(1)}s–{b.end_sec.toFixed(1)}s
                        <div className="text-[10px] text-zinc-400">{b.duration_sec.toFixed(1)}s</div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-zinc-900 dark:text-zinc-100">
                        {b.on_screen_text}
                      </td>
                      <td className="py-3 px-4 text-zinc-700 dark:text-zinc-300 max-w-sm">
                        {b.spoken_text}
                      </td>
                      <td className="py-3 px-4 text-zinc-500 dark:text-zinc-400 max-w-xs">
                        <div>{b.visual_direction}</div>
                        <div className="text-[11px] text-violet-600 dark:text-violet-400 mt-0.5">{b.pacing_notes}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
