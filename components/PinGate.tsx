"use client";

import {
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Lock, Unlock } from "lucide-react";
import Logo from "@/components/Logo";

const PIN_LENGTH = 4;

function sanitizeNext(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  if (raw === "/gate" || raw.startsWith("/gate?")) return "/";
  return raw;
}

export default function PinGate({ next }: { next?: string }) {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(Array(PIN_LENGTH).fill(""));
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle");
  const [failedAttempts, setFailedAttempts] = useState(0);
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);

  const pin = digits.join("");
  const complete = pin.length === PIN_LENGTH;

  function focusBox(index: number) {
    inputsRef.current[Math.max(0, Math.min(PIN_LENGTH - 1, index))]?.focus();
  }

  function setDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, "").slice(-1);
    setDigits((prev) => {
      const copy = [...prev];
      copy[index] = digit;
      return copy;
    });
    if (digit && index < PIN_LENGTH - 1) focusBox(index + 1);
  }

  function handleChange(index: number) {
    return (event: ChangeEvent<HTMLInputElement>) =>
      setDigit(index, event.target.value);
  }

  function handleKeyDown(index: number) {
    return (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Backspace") {
        event.preventDefault();
        if (digits[index]) {
          setDigit(index, "");
        } else if (index > 0) {
          setDigit(index - 1, "");
          focusBox(index - 1);
        }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        focusBox(index - 1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        focusBox(index + 1);
      }
    };
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text").replace(/\D/g, "");
    if (!text) return;
    event.preventDefault();
    const pasted = text.slice(0, PIN_LENGTH).split("");
    setDigits((prev) => prev.map((_, i) => pasted[i] ?? (i < pasted.length ? "" : prev[i])));
    focusBox(Math.min(pasted.length, PIN_LENGTH - 1));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!complete || status === "checking") return;
    setStatus("checking");
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (response.ok) {
        router.replace(sanitizeNext(next));
        return;
      }
      throw new Error("rejected");
    } catch {
      setStatus("error");
      setFailedAttempts((count) => count + 1);
      setDigits(Array(PIN_LENGTH).fill(""));
      focusBox(0);
    }
  }

  return (
    <div className="relative grid min-h-dvh w-full place-items-center overflow-x-clip bg-paper px-4 py-10 text-ink">
      {/* Ambient glow (GPU-only, decorative) */}
      <div
        aria-hidden="true"
        className="ambient-glow pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(560px 260px at 50% -60px, var(--accent-soft), transparent 70%)",
        }}
      />

      <motion.div
        key={failedAttempts}
        initial={{ opacity: 0, y: 12 }}
        animate={
          status === "error"
            ? { opacity: 1, y: 0, x: [0, -12, 12, -8, 8, 0] }
            : { opacity: 1, y: 0, x: 0 }
        }
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative w-full max-w-sm rounded-2xl border border-line bg-card p-6 shadow-2xl sm:p-8"
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <Logo size={64} />
          <div className="min-w-0">
            <p className="font-display text-2xl font-extrabold tracking-tight text-ink">
              NullPrint
            </p>
            <p className="mt-1 flex items-center justify-center gap-1.5 font-mono text-[11px] tracking-widest text-muted uppercase">
              <Lock size={12} className="shrink-0" />
              Restricted access
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-5">
          <div
            className="flex items-center justify-center gap-2 sm:gap-2.5"
            role="group"
            aria-label="4-digit access PIN"
          >
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputsRef.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                aria-label={`PIN digit ${index + 1}`}
                value={digit}
                onChange={handleChange(index)}
                onKeyDown={handleKeyDown(index)}
                onPaste={handlePaste}
                autoFocus={index === 0}
                className={`h-13 w-10 min-w-0 rounded-lg border bg-paper text-center font-mono text-xl font-semibold text-ink transition-shadow sm:w-11 ${
                  status === "error"
                    ? "border-negative"
                    : "border-line focus:border-accent"
                } focus:shadow-[0_0_0_3px_var(--accent-soft)] focus:outline-none`}
              />
            ))}
          </div>

          <p
            role="status"
            aria-live="polite"
            className={`min-h-4 text-center text-xs ${
              status === "error" ? "text-negative" : "text-muted"
            }`}
          >
            {status === "error"
              ? "Incorrect PIN — try again."
              : "Enter the 4-digit PIN to open the workspace."}
          </p>

          <button
            type="submit"
            disabled={!complete || status === "checking"}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent font-display text-sm font-bold tracking-tight text-[#06231a] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Unlock size={16} className="shrink-0" />
            {status === "checking" ? "Checking…" : "Access"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
