import type { Metadata } from "next";
import { DocsLayout } from "@/components/docs/DocsLayout";
import { getDocsMetadata } from "@/lib/docs-metadata";

interface Props {
  searchParams: Promise<{ section?: string }>;
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const resolved = await searchParams;
  return getDocsMetadata(resolved?.section);
}

export default async function DocsPage({ searchParams }: Props) {
  const resolved = await searchParams;
  return <DocsLayout initialSection={resolved?.section || "getting-started"} />;
}
