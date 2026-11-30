import type { Metadata } from "next";
import { DocsLayout } from "@/components/docs/DocsLayout";
import { getDocsMetadata } from "@/lib/docs-metadata";

interface Props {
  searchParams: Promise<{ section?: string | string[] }>;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const resolved = await searchParams;
  const section = typeof resolved.section === "string" ? resolved.section : undefined;
  return getDocsMetadata(section);
}

export default async function DocsPage({ searchParams }: Props) {
  const resolved = await searchParams;
  const section = typeof resolved.section === "string" ? resolved.section : undefined;
  return <DocsLayout initialSection={section || "getting-started"} />;
}
