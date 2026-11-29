import type { Severity } from "@/data/advisories";

const STYLES: Record<Severity, string> = {
  Critical: "bg-negative text-white",
  High: "bg-negative/10 text-negative",
  Medium: "bg-warning/10 text-warning",
  Low: "bg-muted/10 text-muted",
};

export default function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${STYLES[severity]}`}
    >
      {severity}
    </span>
  );
}
