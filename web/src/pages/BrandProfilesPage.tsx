import { useState } from "react";
import {
  AlertCircle,
  Download,
  Edit3,
  ExternalLink,
  Loader2,
  Plus,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api/client";
import type { BrandProfile } from "../types";
import { downloadCsv } from "../utils/csv";

interface BrandProfilesPageProps {
  brands: BrandProfile[];
  onReload: () => Promise<void>;
}

const EMPTY_FORM = {
  name: "",
  category: "Waterproof Jewelry",
  product: "",
  audience: "",
  uspsText: "",
  offer: "",
  tone: "Direct, high-conviction UGC",
  bannedText: "",
  cta_default: "Shop the collection today",
  website_url: "",
};

export function BrandProfilesPage({ brands, onReload }: BrandProfilesPageProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setFormOpen(true);
  };

  const openEdit = (bp: BrandProfile) => {
    setEditingId(bp.id);
    setError(null);
    setForm({
      name: bp.name,
      category: bp.category,
      product: bp.product,
      audience: bp.audience,
      uspsText: bp.usps.join("\n"),
      offer: bp.offer,
      tone: bp.tone,
      bannedText: bp.banned_claims.join(", "),
      cta_default: bp.cta_default,
      website_url: bp.website_url,
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || "DTC Ecommerce",
        product: form.product.trim(),
        audience: form.audience.trim(),
        usps: form.uspsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
        offer: form.offer.trim(),
        tone: form.tone.trim() || "Direct, authentic founder UGC",
        banned_claims: form.bannedText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        cta_default: form.cta_default.trim() || "Shop the collection today",
        website_url: form.website_url.trim(),
      };
      if (editingId) {
        await api.updateBrandProfile(editingId, payload);
      } else {
        await api.createBrandProfile(payload);
      }
      setFormOpen(false);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save brand profile");
    } finally {
      setSaving(false);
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
      await api.deleteBrandProfile(id);
      setConfirmDeleteId(null);
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete brand profile");
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = brands.filter(
    (b) =>
      !search.trim() ||
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.product.toLowerCase().includes(search.toLowerCase()) ||
      b.category.toLowerCase().includes(search.toLowerCase())
  );

  const handleExportCsv = () => {
    downloadCsv(
      "open-ad-ripper-brand-profiles.csv",
      ["ID", "Name", "Category", "Product", "Audience", "USPs", "Offer", "Tone", "Banned Claims", "Default CTA", "Website URL", "Demo"],
      filtered.map((b) => [
        b.id,
        b.name,
        b.category,
        b.product,
        b.audience,
        b.usps.join(" | "),
        b.offer,
        b.tone,
        b.banned_claims.join(" | "),
        b.cta_default,
        b.website_url,
        b.is_demo ? "demo" : "live",
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter brand profiles..."
          className="flex-1 sm:flex-none min-w-[180px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-900 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" /> New Brand Profile
          </button>
        </div>
      </div>

      {error && !formOpen && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Create / Edit Drawer Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-violet-500/40 bg-white dark:bg-[#111114] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {editingId ? "Edit Brand Profile" : "Create DTC Brand Profile"}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              aria-label="Close form"
              className="text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-zinc-500 mb-1">Brand Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Aurelia Cove"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">Category</label>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">Hero Product *</label>
              <input
                required
                value={form.product}
                onChange={(e) => setForm({ ...form, product: e.target.value })}
                placeholder="e.g. 18k Gold PVD Waterproof Herringbone Chain"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">Core Offer *</label>
              <input
                required
                value={form.offer}
                onChange={(e) => setForm({ ...form, offer: e.target.value })}
                placeholder="e.g. Buy 2 Get 1 Free + Lifetime Color Warranty"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">Target Audience *</label>
              <input
                required
                value={form.audience}
                onChange={(e) => setForm({ ...form, audience: e.target.value })}
                placeholder="e.g. Style-conscious women 22–42 who gym, swim, and travel daily"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">Store / Website URL</label>
              <input
                type="url"
                value={form.website_url}
                onChange={(e) => setForm({ ...form, website_url: e.target.value })}
                placeholder="https://yourbrand.com"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-zinc-500 mb-1">USPs (one per line)</label>
              <textarea
                rows={4}
                value={form.uspsText}
                onChange={(e) => setForm({ ...form, uspsText: e.target.value })}
                placeholder={"316L surgical steel + 18k PVD\nShower & ocean safe\nLifetime warranty"}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
              />
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-zinc-500 mb-1">Tone of Voice</label>
                <input
                  value={form.tone}
                  onChange={(e) => setForm({ ...form, tone: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="block text-zinc-500 mb-1">Banned Claims (comma-separated guardrails)</label>
                <input
                  value={form.bannedText}
                  onChange={(e) => setForm({ ...form, bannedText: e.target.value })}
                  placeholder="solid 24k gold, cures acne, guaranteed weight loss"
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="block text-zinc-500 mb-1">Default CTA</label>
                <input
                  value={form.cta_default}
                  onChange={(e) => setForm({ ...form, cta_default: e.target.value })}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0a0a0b] px-3 py-2 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-violet-500"
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? "Saving..." : editingId ? "Update Profile" : "Save Profile"}
            </button>
          </div>
        </form>
      )}

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-12 text-center space-y-2.5">
          <Tag className="h-8 w-8 text-zinc-400 mx-auto" />
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {search.trim() ? "No brand profiles match your search" : "No brand profiles yet"}
          </div>
          <p className="text-xs text-zinc-500 max-w-md mx-auto">
            {search.trim()
              ? "Try clearing your filter to view all configured brand profiles."
              : "Add your DTC brand's product, USPs, offer, and banned-claims guardrails so Transmute Studio can write on-brand scripts."}
          </p>
          {search.trim() ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-2 px-3.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-violet-600 dark:text-violet-400"
            >
              Clear filter
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreate}
              className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> Create Brand Profile
            </button>
          )}
        </div>
      ) : (
        /* Brand Cards */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {filtered.map((bp) => (
            <div
              key={bp.id}
              className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 sm:p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                        {bp.category}
                      </span>
                      {bp.is_demo && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25">
                          Demo
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-50 flex items-center gap-2 mt-0.5">
                      <Tag className="h-4 w-4 text-violet-500 shrink-0" />
                      <span className="truncate">{bp.name}</span>
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(bp)}
                      className="p-1.5 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      title="Edit"
                      aria-label={`Edit ${bp.name}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === bp.id}
                      onClick={() => handleDelete(bp.id)}
                      onBlur={() => {
                        if (confirmDeleteId === bp.id) setConfirmDeleteId(null);
                      }}
                      className={`p-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        confirmDeleteId === bp.id
                          ? "bg-rose-600 text-white px-2"
                          : "text-zinc-500 dark:text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                      }`}
                      title={confirmDeleteId === bp.id ? "Click again to confirm delete" : "Delete"}
                      aria-label={`Delete ${bp.name}`}
                    >
                      {deletingId === bp.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : confirmDeleteId === bp.id ? (
                        "Confirm?"
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="text-xs space-y-1.5">
                  <div>
                    <span className="text-zinc-500">Product: </span>
                    <span className="font-medium text-zinc-900 dark:text-zinc-200">{bp.product}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">Offer: </span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">{bp.offer}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">Audience: </span>
                    <span className="text-zinc-700 dark:text-zinc-300">{bp.audience}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">Tone: </span>
                    <span className="text-zinc-700 dark:text-zinc-300">{bp.tone}</span>
                  </div>
                </div>

                {bp.usps.length > 0 && (
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                      Key USPs
                    </div>
                    <ul className="space-y-1 text-xs text-zinc-700 dark:text-zinc-300 list-disc pl-4">
                      {bp.usps.map((u, i) => (
                        <li key={i}>{u}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {bp.banned_claims.length > 0 && (
                  <div className="rounded-lg bg-rose-500/8 border border-rose-500/20 p-2.5">
                    <div className="text-[10px] font-semibold uppercase text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <ShieldAlert className="h-3 w-3" /> Banned Claims Filter
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {bp.banned_claims.map((c, i) => (
                        <span
                          key={i}
                          className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-mono"
                        >
                          {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 flex items-center justify-between gap-2">
                <span className="truncate">CTA: {bp.cta_default}</span>
                {bp.website_url && (
                  <a
                    href={bp.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-400 hover:underline shrink-0"
                  >
                    Site <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
