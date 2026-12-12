export type NavPage =
  | "dashboard"
  | "library"
  | "rip-detail"
  | "transmute"
  | "renders"
  | "brands"
  | "settings";

export interface IntegrationStatus {
  id: string;
  name: string;
  repo: string;
  license: string;
  status: "configured" | "fallback" | "optional" | "missing";
  active_engine: string;
  detail: string;
  how_to_configure: string;
}

export interface HealthResponse {
  status: string;
  app: string;
  version: string;
  mode: "demo" | "live";
  demo_data_loaded: boolean;
  port: number;
  counts: {
    rips: number;
    scripts: number;
    render_jobs: number;
    brand_profiles: number;
  };
  integrations: IntegrationStatus[];
}

export interface BeatPreview {
  beat_type: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
}

export interface RipSummary {
  id: number;
  title: string;
  source_url: string;
  source_platform: string;
  brand_category: string;
  advertiser_name: string;
  hook_text: string;
  hook_score: number;
  duration_sec: number;
  aspect_ratio: string;
  width: number;
  height: number;
  fps: number;
  status: string;
  error_message: string | null;
  video_url: string | null;
  thumbnail_url: string | null;
  transcript_engine: string;
  llm_engine: string;
  days_active: number;
  est_spend_tier: string;
  scene_count: number;
  beat_count: number;
  script_count: number;
  beats_preview: BeatPreview[];
  scene_thumbnails: string[];
  is_demo: boolean;
  created_at: string;
}

export interface SceneItem {
  id: number;
  scene_index: number;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  thumbnail_path: string | null;
  thumbnail_url: string | null;
  visual_summary: string;
  dominant_color: string;
}

export interface WordItem {
  id: number;
  word_index: number;
  text: string;
  start_sec: number;
  end_sec: number;
  confidence: number;
}

export interface BeatItem {
  id: number;
  beat_index: number;
  beat_type: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  spoken_text: string;
  on_screen_text: string;
  visual_direction: string;
  pacing_notes: string;
}

export interface ScriptSummary {
  id: number;
  rip_id: number;
  rip_title: string | null;
  brand_profile_id: number;
  brand_profile_name: string | null;
  title: string;
  angle: string;
  tone: string;
  total_duration_sec: number;
  llm_engine: string;
  hook_variant: string;
  compliance_notes: string;
  is_demo: boolean;
  created_at: string;
  shot_count: number;
  render_count: number;
}

export interface RipDetail extends RipSummary {
  transcript_text: string;
  scenes: SceneItem[];
  words: WordItem[];
  beats: BeatItem[];
  scripts: ScriptSummary[];
}

export interface RewrittenBeat {
  beat_index: number;
  beat_type: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  original_spoken?: string;
  original_on_screen?: string;
  rewritten_spoken: string;
  rewritten_on_screen: string;
  rationale?: string;
}

export interface ShotListItem {
  id: number;
  shot_index: number;
  beat_type: string;
  start_sec: number;
  end_sec: number;
  duration_sec: number;
  shot_type: string;
  visual_action: string;
  on_screen_text: string;
  audio_vo: string;
  seedance_prompt: string;
  broll_notes: string;
}

export interface ScriptDetail extends ScriptSummary {
  beats_json: RewrittenBeat[];
  full_voiceover: string;
  shot_list: ShotListItem[];
  original_beats: BeatItem[];
}

export interface RenderedOutputFile {
  aspect_ratio: string;
  path: string;
  url: string;
  r2_url?: string | null;
  width: number;
  height: number;
  duration_sec: number;
  size_bytes: number;
}

export interface RenderJob {
  id: number;
  script_id: number;
  script_title: string | null;
  brand_profile_name: string | null;
  status: "queued" | "processing" | "completed" | "failed";
  progress_pct: number;
  stage: string;
  caption_style: string;
  aspect_ratios: string[];
  remove_silence: boolean;
  silence_removed_sec: number;
  silence_engine: string;
  input_clips: string[];
  output_files: RenderedOutputFile[];
  error_message: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface BrandProfile {
  id: number;
  name: string;
  category: string;
  product: string;
  audience: string;
  usps: string[];
  offer: string;
  tone: string;
  banned_claims: string[];
  cta_default: string;
  website_url: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface CaptionStylePreset {
  id: string;
  name: string;
  description: string;
  text_color: string;
  highlight_color: string;
  stroke_color: string;
  uppercase: boolean;
  words_per_line: number;
}

export interface AspectRatioPreset {
  id: string;
  name: string;
  platforms: string[];
  width: number;
  height: number;
  safe_zone: {
    top_pct: number;
    bottom_pct: number;
    left_pct: number;
    right_pct: number;
    notes: string;
  };
}

export interface PresetsResponse {
  caption_styles: CaptionStylePreset[];
  aspect_ratios: AspectRatioPreset[];
  beat_types: Record<string, { label: string; color: string; goal: string }>;
}

export interface DashboardResponse {
  kpis: {
    total_rips: number;
    total_scripts: number;
    completed_renders: number;
    total_render_jobs: number;
    brand_profiles: number;
    avg_hook_score: number;
    avg_duration_sec: number;
    total_silence_cut_sec: number;
  };
  beat_avg_chart: {
    beat_type: string;
    label: string;
    avg_sec: number;
    count: number;
    color: string;
  }[];
  category_chart: {
    category: string;
    rips: number;
    avg_hook_score: number;
    avg_days_active: number;
  }[];
  rip_performance: {
    id: number;
    name: string;
    title: string;
    hook_score: number;
    duration_sec: number;
    days_active: number;
    scenes: number;
  }[];
  recent_rips: RipSummary[];
}

export interface SettingsResponse {
  mode: "demo" | "live";
  env: Record<string, string>;
  integrations: IntegrationStatus[];
}
