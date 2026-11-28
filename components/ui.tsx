"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

export function SectionTitle({
  icon,
  title,
  desc,
}: {
  icon: ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="mb-5">
      <h2 className="flex items-center gap-2 font-mono text-lg font-semibold tracking-tight text-emerald-300">
        <span className="text-emerald-400">{icon}</span>
        {title}
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-relaxed text-zinc-400">
        {desc}
      </p>
    </div>
  );
}

export const inputCls =
  "w-full rounded-lg border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none transition focus:border-emerald-500/60 focus:ring-2 focus:ring-emerald-500/20";

export const labelCls =
  "mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function CopyButton({
  text,
  label = "Salin",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        if (await copyText(text)) {
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        }
      }}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20 ${className}`}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Tersalin!" : label}
    </button>
  );
}
