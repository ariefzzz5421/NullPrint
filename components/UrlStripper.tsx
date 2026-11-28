"use client";

import { useMemo, useState } from "react";
import { Eraser, Link2, ShieldCheck, TriangleAlert } from "lucide-react";
import { CopyButton, inputCls, labelCls, SectionTitle } from "./ui";

const ALWAYS_STRIP = new Set([
  "igsh",
  "igshid",
  "avpt",
  "fbclid",
  "gclid",
  "dclid",
  "msclkid",
  "twclid",
  "si",
  "mc_cid",
  "mc_eid",
  "_hsenc",
  "_hsmi",
  "vero_id",
  "spm",
  "scm",
]);

const SOCIAL_HOSTS = [
  "instagram.com",
  "facebook.com",
  "fb.com",
  "tiktok.com",
  "x.com",
  "twitter.com",
  "youtube.com",
  "youtu.be",
  "linkedin.com",
  "threads.net",
  "snapchat.com",
];

const X_HOSTS = ["x.com", "twitter.com"];

function hostMatches(host: string, list: string[]) {
  const h = host.toLowerCase();
  return list.some((d) => h === d || h.endsWith(`.${d}`));
}

type CleanResult = {
  cleaned: string;
  removed: Array<{ key: string; value: string }>;
  changed: boolean;
} | null;

function cleanUrl(raw: string): { result: CleanResult; error: string | null } {
  const trimmed = raw.trim();
  if (!trimmed) return { result: null, error: null };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    try {
      url = new URL(`https://${trimmed}`);
    } catch {
      return { result: null, error: "URL tidak valid — periksa lagi tautannya." };
    }
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    return { result: null, error: "Hanya tautan http/https yang didukung." };
  }

  const isX = hostMatches(url.hostname, X_HOSTS);
  const isSocial = hostMatches(url.hostname, SOCIAL_HOSTS);
  const removed: Array<{ key: string; value: string }> = [];

  for (const key of [...url.searchParams.keys()]) {
    const lk = key.toLowerCase();
    const strip =
      lk.startsWith("utm_") ||
      ALWAYS_STRIP.has(lk) ||
      (isX && (lk === "s" || lk === "t")) ||
      (isSocial && (lk === "ref" || lk === "ref_src"));
    if (strip) {
      removed.push({ key, value: url.searchParams.get(key) ?? "" });
      url.searchParams.delete(key);
    }
  }

  const cleaned = url.toString();
  return {
    result: { cleaned, removed, changed: cleaned !== trimmed },
    error: null,
  };
}

const SAMPLES: Array<{ label: string; url: string }> = [
  {
    label: "Contoh: Instagram",
    url: "https://www.instagram.com/p/C8xContoh/?igsh=MTFqejB2&utm_source=ig_web_copy_link&utm_medium=social",
  },
  {
    label: "Contoh: YouTube",
    url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=AbCdEfGhIjKlMnOp&utm_source=share",
  },
];

export default function UrlStripper() {
  const [raw, setRaw] = useState("");
  const { result, error } = useMemo(() => cleanUrl(raw), [raw]);

  return (
    <div>
      <SectionTitle
        icon={<Eraser size={20} />}
        title="URL Tracker Stripper"
        desc="Tautan dari media sosial sering membawa parameter pelacak (utm, igsh, fbclid, si, dan lainnya) yang bisa mengidentifikasi siapa yang membagikan link. Tempel tautan di sini untuk mendapatkan versi bersihnya — prosesnya 100% lokal."
      />

      <label className={labelCls} htmlFor="strip-input">
        Tautan kotor
      </label>
      <textarea
        id="strip-input"
        className={`${inputCls} min-h-20 resize-y font-mono text-xs leading-relaxed`}
        placeholder="Tempel URL di sini, cth: https://www.instagram.com/p/...?igsh=...&utm_source=..."
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        spellCheck={false}
      />

      <div className="mt-2 flex flex-wrap gap-2">
        {SAMPLES.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setRaw(s.url)}
            className="rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1 font-mono text-[11px] text-zinc-400 transition hover:border-emerald-500/40 hover:text-emerald-300"
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-4 flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          <TriangleAlert size={14} className="shrink-0" />
          {error}
        </p>
      )}

      {result && (
        <div className="mt-5 space-y-4">
          <div>
            <label className={labelCls}>Tautan bersih</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <code className="nice-scroll flex-1 overflow-x-auto whitespace-nowrap rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2.5 font-mono text-xs text-emerald-200">
                {result.cleaned}
              </code>
              <CopyButton text={result.cleaned} label="Salin link bersih" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-[11px] text-zinc-500">
            <span className="inline-flex items-center gap-1.5">
              <Link2 size={12} />
              Panjang sebelum: {raw.trim().length} karakter
            </span>
            <span>Panjang sesudah: {result.cleaned.length} karakter</span>
            <span>
              Parameter dibuang: {result.removed.length}
            </span>
          </div>

          {result.removed.length > 0 ? (
            <div>
              <span className={labelCls}>Yang dibuang</span>
              <div className="flex flex-wrap gap-1.5">
                {result.removed.map((r, i) => (
                  <span
                    key={`${r.key}-${i}`}
                    className="rounded-md border border-red-500/25 bg-red-500/10 px-2 py-1 font-mono text-[11px] text-red-300 line-through decoration-red-400/60"
                    title={r.value}
                  >
                    {r.key}
                    {r.value ? `=${r.value.length > 18 ? `${r.value.slice(0, 18)}…` : r.value}` : ""}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p className="flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-300">
              <ShieldCheck size={14} className="shrink-0" />
              Tautan ini sudah bersih — tidak ada parameter pelacak yang
              ditemukan.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
