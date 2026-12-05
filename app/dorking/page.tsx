import { Suspense } from "react";
import DorkingRedirect from "@/components/DorkingRedirect";

export default function DorkingPage() {
  return (
    <Suspense fallback={null}>
      <DorkingRedirect />
    </Suspense>
  );
}
