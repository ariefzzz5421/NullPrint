import { Suspense } from "react";
import type { Metadata } from "next";
import OsintWorkspace from "@/components/OsintWorkspace";

export const metadata: Metadata = {
  title: "OSINT — NullPrint",
  description:
    "Check a username's footprint across 16 platforms with direct profile-existence checks.",
};

type SearchParams = Promise<{ u?: string | string[] }>;

async function OsintWithParams({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const u = Array.isArray(params.u) ? params.u[0] : params.u;
  return <OsintWorkspace initialUsername={u ?? ""} />;
}

export default function OsintPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={null}>
      <OsintWithParams searchParams={searchParams} />
    </Suspense>
  );
}
