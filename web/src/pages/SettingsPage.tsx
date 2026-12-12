import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  RotateCcw,
  Save,
  Wrench,
} from "lucide-react";
import { api } from "../api/client";
import type { SettingsResponse } from "../types";

interface SettingsPageProps {
  onReloadAll: () => Promise<void>;
}

interface EnvFieldSpec {
  key: string;
  label: string;
  placeholder: string;
  secret?: boolean;
  options?: string[];
}

const ENV_FIELD_GROUPS: {
  title: string;
  description: string;
  fields: EnvFieldSpec[];
}[] = [
  {
    title: "Local LLM (Ollama — Free, MIT)",
    description: "Run beat breakdown & script transmutation 100% locally on your Mac/PC with Ollama.",
    fields: [
      { key: "OLLAMA_ENABLED", label: "OLLAMA_ENABLED", placeholder: "false", options: ["false", "true"] },
      { key: "OLLAMA_HOST", label: "OLLAMA_HOST", placeholder: "http://localhost:11434" },
      { key: "OLLAMA_MODEL", label: "OLLAMA_MODEL", placeholder: "llama3.1:8b" },
    ],
  },
  {
    title: "Optional Cloud LLM Keys",
    description: "Drop in an Anthropic or Gemini API key for frontier creative strategy. Stored only in your local .env and masked on read.",
    fields: [
      { key: "ANTHROPIC_API_KEY", label: "ANTHROPIC_API_KEY", placeholder: "sk-ant-...", secret: true },
      { key: "ANTHROPIC_MODEL", label: "ANTHROPIC_MODEL", placeholder: "claude-3-5-sonnet-latest" },
      { key: "GEMINI_API_KEY", label: "GEMINI_API_KEY", placeholder: "AIza...", secret: true },
      { key: "GEMINI_MODEL", label: "GEMINI_MODEL", placeholder: "gemini-2.5-flash" },
    ],
  },
  {
    title: "Transcription, Silence Cutter & Database",
    description: "Tune whisperX, FFmpeg silence detection thresholds, or swap SQLite to Postgres/Neon.",
    fields: [
      { key: "APP_MODE", label: "APP_MODE", placeholder: "auto", options: ["auto", "demo", "live"] },
      { key: "DATABASE_URL", label: "DATABASE_URL", placeholder: "sqlite:///./data/ad_ripper.db" },
      { key: "WHISPER_MODEL", label: "WHISPER_MODEL", placeholder: "small" },
      { key: "SILENCE_THRESHOLD_DB", label: "SILENCE_THRESHOLD_DB (-90 to 0)", placeholder: "-32" },
      { key: "SILENCE_MIN_DURATION", label: "SILENCE_MIN_DURATION (0.05–10s)", placeholder: "0.45" },
    ],
  },
  {
    title: "Cloudflare R2 & Open Ad Spy Swipe File (Optional)",
    description: "Mirror rendered MP4s to R2 and link breakdowns back to your self-hosted Open Ad Spy instance.",
    fields: [
      { key: "R2_ENDPOINT", label: "R2_ENDPOINT", placeholder: "https://<account-id>.r2.cloudflarestorage.com" },
      { key: "R2_BUCKET", label: "R2_BUCKET", placeholder: "ad-ripper-outputs" },
      { key: "R2_PUBLIC_URL", label: "R2_PUBLIC_URL", placeholder: "https://media.yourdomain.com" },
      { key: "R2_ACCESS_KEY_ID", label: "R2_ACCESS_KEY_ID", placeholder: "", secret: true },
      { key: "R2_SECRET_ACCESS_KEY", label: "R2_SECRET_ACCESS_KEY", placeholder: "", secret: true },
      { key: "SWIPE_FILE_API_URL", label: "SWIPE_FILE_API_URL", placeholder: "http://localhost:8765" },
      { key: "SWIPE_FILE_API_KEY", label: "SWIPE_FILE_API_KEY", placeholder: "", secret: true },
    ],
  },
];

export function SettingsPage({ onReloadAll }: SettingsPageProps) {
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetBanner, setResetBanner] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getSettings();
      setSettings(res);
      setFormValues(res.env);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    setSaveError(null);
    try {
      const res = await api.saveSettings(formValues);
      setSettings({ mode: res.mode, env: res.env, integrations: res.integrations });
      setFormValues(res.env);
      setSavedBanner(true);
      await onReloadAll();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setResetting(true);
    setSaveError(null);
    setResetBanner(null);
    try {
      const res = await api.resetDemo();
      setConfirmReset(false);
      setResetBanner(
        `Demo dataset restored: ${res.counts.brand_profiles ?? 0} brand profiles, ${res.counts.rips ?? 0} rips, ${res.counts.scripts ?? 0} scripts.`
      );
      await onReloadAll();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to reset demo dataset");
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-10 text-center text-xs text-zinc-500 flex items-center justify-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
        Probing local pipeline integrations and settings...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{loadError}</span>
        </div>
        <button
          type="button"
          onClick={loadSettings}
          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Integrations Status Grid */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <Wrench className="h-4 w-4 text-violet-500" />
              Pipeline Engines &amp; Upstream Open-Source Integrations
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Live status probed from this machine. Zero hardcoded secrets; optional ML extras load lazily.
            </p>
          </div>
          <button
            type="button"
            disabled={resetting}
            onClick={handleResetDemo}
            onBlur={() => setConfirmReset(false)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-50 transition-colors ${
              confirmReset
                ? "border-rose-500 bg-rose-600 text-white hover:bg-rose-500"
                : "border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
            }`}
          >
            {resetting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
            {confirmReset ? "Click Again to Confirm Reset" : "Reset Demo Dataset"}
          </button>
        </div>

        {resetBanner && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{resetBanner}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {(settings?.integrations || []).map((integ) => (
            <div
              key={integ.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0a0a0b] p-4 flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {integ.name}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase shrink-0 ${
                      integ.status === "configured"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                        : integ.status === "fallback"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                        : integ.status === "optional"
                        ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                        : "bg-rose-500/15 text-rose-700 dark:text-rose-400"
                    }`}
                  >
                    {integ.status}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-violet-600 dark:text-violet-400 break-words">
                  {integ.active_engine} · {integ.license}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {integ.detail}
                </p>
              </div>
              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800/80 space-y-1">
                <p className="text-[11px] text-zinc-500">{integ.how_to_configure}</p>
                <a
                  href={integ.repo}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-600 dark:text-violet-400 hover:underline"
                >
                  Docs / Upstream Repo <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Local .env Editor */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-violet-500" />
              Connect Keys &amp; Local Environment (.env)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Secrets are saved directly to your local <code className="font-mono">.env</code> file and masked when read back.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save to .env
          </button>
        </div>

        {savedBanner && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Saved to local .env and reloaded runtime configuration.
          </div>
        )}

        {saveError && (
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {ENV_FIELD_GROUPS.map((group) => (
            <div
              key={group.title}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-[#0a0a0b] p-4 space-y-3"
            >
              <div>
                <h3 className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{group.title}</h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">{group.description}</p>
              </div>
              <div className="space-y-2.5">
                {group.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-[11px] font-mono text-zinc-500 mb-1">
                      {field.label}
                    </label>
                    {field.options ? (
                      <select
                        value={formValues[field.key] || field.placeholder}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
                      >
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={formValues[field.key] ?? ""}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        autoComplete="off"
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </form>
    </div>
  );
}
