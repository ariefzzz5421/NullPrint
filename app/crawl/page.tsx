import type { Metadata } from "next";
import CrawlWorkspace from "@/components/CrawlWorkspace";

export const metadata: Metadata = {
  title: "Site Crawl — NullPrint",
  description:
    "Crawl a site to identify its kind, tech stack and versions, page language, internal pages and link profile.",
};

export default function CrawlPage() {
  return <CrawlWorkspace />;
}
