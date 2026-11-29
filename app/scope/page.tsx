import ScopeChecklist from "@/components/ScopeChecklist";

export default function ScopePage() {
  return (
    <div className="min-w-0">
      <p className="max-w-[68ch] text-sm leading-relaxed text-muted">
        Confirm the rules of engagement before running a scan — authorization
        first, tooling second.
      </p>
      <div className="mt-5">
        <ScopeChecklist />
      </div>
    </div>
  );
}
