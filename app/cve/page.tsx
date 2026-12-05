import type { Metadata } from "next";
import CveWorkspace from "@/components/CveWorkspace";

export const metadata: Metadata = {
  title: "CVE Intelligence — NullPrint",
  description:
    "Currently exploited and recently published vulnerabilities: the CISA Known Exploited Vulnerabilities catalog and the latest critical and high-severity CVEs from NVD.",
};

export default function CvePage() {
  return <CveWorkspace />;
}
