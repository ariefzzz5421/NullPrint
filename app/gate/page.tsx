import { Suspense } from "react";
import type { Metadata } from "next";
import PinGate from "@/components/PinGate";

export const metadata: Metadata = {
  title: "NullPrint — Locked",
  robots: { index: false, follow: false },
};

type SearchParams = Promise<{ next?: string | string[] }>;

async function GateWithParams({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const next = Array.isArray(params.next) ? params.next[0] : params.next;
  return <PinGate next={next} />;
}

export default function GatePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={null}>
      <GateWithParams searchParams={searchParams} />
    </Suspense>
  );
}
