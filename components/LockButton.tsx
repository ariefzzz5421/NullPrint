"use client";

import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

export default function LockButton() {
  const router = useRouter();

  async function lock() {
    try {
      await fetch("/api/unlock", { method: "DELETE" });
    } catch {
      /* cookie clear is best-effort; the gate will still be shown */
    }
    router.replace("/gate");
  }

  return (
    <button
      type="button"
      onClick={lock}
      className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-lg border border-line bg-paper px-3 text-sm font-medium text-muted transition-colors hover:text-ink"
    >
      <Lock size={16} className="shrink-0" />
      <span className="truncate">Lock</span>
    </button>
  );
}
