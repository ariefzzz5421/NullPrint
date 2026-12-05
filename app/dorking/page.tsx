import { Suspense } from "react";
import type { Metadata } from "next";
import DorkingWorkspace from "@/components/DorkingWorkspace";

export const metadata: Metadata = {
  title: "Dorking — NullPrint",
  description:
    "Generate Google dork queries for a username across social platforms and the open web.",
};

type SearchParams = Promise<{ u?: string | string[] }>;

async function DorkingWithParams({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const u = Array.isArray(params.u) ? params.u[0] : params.u;
  return <DorkingWorkspace initialUsername={u ?? ""} />;
}

export default function DorkingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={null}>
      <DorkingWithParams searchParams={searchParams} />
    </Suspense>
  );
}
