"use client";

import { motion } from "motion/react";

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ScoreGauge({
  score,
  grade,
}: {
  score: number | null;
  grade: string | null;
}) {
  const hasScore = score !== null && grade !== null;
  const fraction = hasScore ? Math.max(0, Math.min(100, score)) / 100 : 0;
  const offset = CIRCUMFERENCE * (1 - fraction);
  const stroke = !hasScore
    ? "var(--line)"
    : score >= 85
      ? "var(--positive)"
      : score >= 40
        ? "var(--warning)"
        : "var(--negative)";

  return (
    <div className="relative mx-auto h-[132px] w-[132px]">
      <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
        <circle
          cx="66"
          cy="66"
          r={RADIUS}
          fill="none"
          stroke="var(--line)"
          strokeWidth="10"
        />
        <motion.circle
          cx="66"
          cy="66"
          r={RADIUS}
          fill="none"
          stroke={stroke}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          initial={{ strokeDashoffset: CIRCUMFERENCE }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-extrabold tracking-tight text-ink">
          {hasScore ? grade : "—"}
        </span>
        <span className="font-mono text-xs text-muted tabular-nums">
          {hasScore ? `${score} / 100` : "no scan yet"}
        </span>
      </div>
    </div>
  );
}
