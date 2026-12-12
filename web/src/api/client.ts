import type {
  BrandProfile,
  DashboardResponse,
  HealthResponse,
  PresetsResponse,
  RenderJob,
  RipDetail,
  RipSummary,
  ScriptDetail,
  ScriptSummary,
  SettingsResponse,
} from "../types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) {
        if (typeof err.detail === "string") {
          msg = err.detail;
        } else if (Array.isArray(err.detail)) {
          msg = err.detail
            .map((e: { loc?: string[]; msg?: string }) =>
              e.loc ? `${e.loc.slice(1).join(".")}: ${e.msg}` : e.msg
            )
            .filter(Boolean)
            .join(" · ");
        } else {
          msg = JSON.stringify(err.detail);
        }
      }
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<HealthResponse>("/api/health"),
  dashboard: () => request<DashboardResponse>("/api/dashboard"),
  presets: () => request<PresetsResponse>("/api/presets"),

  listRips: (params?: {
    search?: string;
    category?: string;
    platform?: string;
    sort_by?: string;
    sort_dir?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set("search", params.search);
    if (params?.category && params.category !== "all") q.set("category", params.category);
    if (params?.platform && params.platform !== "all") q.set("platform", params.platform);
    if (params?.sort_by) q.set("sort_by", params.sort_by);
    if (params?.sort_dir) q.set("sort_dir", params.sort_dir);
    const qs = q.toString();
    return request<RipSummary[]>(`/api/rips${qs ? `?${qs}` : ""}`);
  },
  getRip: (id: number) => request<RipDetail>(`/api/rips/${id}`),
  createRip: (payload: {
    url: string;
    title?: string;
    brand_category?: string;
    advertiser_name?: string;
    use_demo_synthetic?: boolean;
  }) =>
    request<RipDetail>("/api/rip", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteRip: (id: number) =>
    request<{ deleted: boolean }>(`/api/rips/${id}`, { method: "DELETE" }),

  listScripts: (ripId?: number) =>
    request<ScriptSummary[]>(`/api/scripts${ripId ? `?rip_id=${ripId}` : ""}`),
  getScript: (id: number) => request<ScriptDetail>(`/api/scripts/${id}`),
  deleteScript: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/scripts/${id}`, { method: "DELETE" }),
  transmute: (payload: {
    rip_id: number;
    brand_profile_id: number;
    angle?: string;
    tone_override?: string;
  }) =>
    request<ScriptDetail>("/api/transmute", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listRenders: () => request<RenderJob[]>("/api/renders"),
  getRender: (id: number) => request<RenderJob>(`/api/render/${id}`),
  deleteRender: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/render/${id}`, { method: "DELETE" }),
  assemble: (payload: {
    script_id: number;
    clip_paths?: string[];
    use_demo?: boolean;
    caption_style?: string;
    aspect_ratios?: string[];
    remove_silence?: boolean;
    sync_render?: boolean;
  }) =>
    request<RenderJob>("/api/assemble", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listBrandProfiles: () => request<BrandProfile[]>("/api/brand-profiles"),
  createBrandProfile: (payload: Omit<BrandProfile, "id" | "is_demo" | "created_at" | "updated_at">) =>
    request<BrandProfile>("/api/brand-profiles", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateBrandProfile: (
    id: number,
    payload: Partial<Omit<BrandProfile, "id" | "is_demo" | "created_at" | "updated_at">>
  ) =>
    request<BrandProfile>(`/api/brand-profiles/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  deleteBrandProfile: (id: number) =>
    request<{ deleted: boolean }>(`/api/brand-profiles/${id}`, { method: "DELETE" }),

  getSettings: () => request<SettingsResponse>("/api/settings"),
  saveSettings: (updates: Record<string, string>) =>
    request<SettingsResponse & { saved: boolean }>("/api/settings", {
      method: "POST",
      body: JSON.stringify({ updates }),
    }),
  resetDemo: () =>
    request<{ reset: boolean; counts: Record<string, number> }>("/api/demo/reset", {
      method: "POST",
    }),
};
