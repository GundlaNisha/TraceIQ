import { describe, it, expect } from "vitest";
import { DOC_SECTIONS, DOCS_SECTION_METADATA, getDocsMetadata } from "../docs-metadata";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";

describe("SEO Configuration & Metadata Tests", () => {
  it("defines metadata for all 13 documentation sections", () => {
    expect(DOC_SECTIONS.length).toBe(13);
    for (const section of DOC_SECTIONS) {
      expect(DOCS_SECTION_METADATA[section]).toBeDefined();
      expect(DOCS_SECTION_METADATA[section].title).toBeTruthy();
      expect(DOCS_SECTION_METADATA[section].description).toBeTruthy();
      expect(DOCS_SECTION_METADATA[section].keywords.length).toBeGreaterThan(0);
    }
  });

  it("generates correct metadata and canonical for /docs", () => {
    const meta = getDocsMetadata();
    expect(meta.title).toBe("Developer Documentation & Quickstart Setup");
    expect(meta.alternates?.canonical).toBe("/docs");
    expect(meta.robots).toMatchObject({ index: true, follow: true });
  });

  it("generates correct self-referencing canonical for /docs?section=ai-agent", () => {
    const meta = getDocsMetadata("ai-agent");
    expect(meta.title).toBe("Autonomous LangGraph AI Coding Agent");
    expect(meta.alternates?.canonical).toBe("/docs?section=ai-agent");
    expect(meta.robots).toMatchObject({
      index: true,
      follow: true,
      googleBot: expect.objectContaining({ index: true, follow: true }),
    });
  });

  it("sitemap contains only valid canonical pages and no redirect URLs", () => {
    const map = sitemap();
    const urls = map.map((entry) => entry.url);

    // Verify root and docs
    expect(urls).toContain("https://traceiqoffi.vercel.app");
    expect(urls).toContain("https://traceiqoffi.vercel.app/docs");

    // Verify all 13 sections
    for (const section of DOC_SECTIONS) {
      expect(urls).toContain(`https://traceiqoffi.vercel.app/docs?section=${section}`);
    }

    // Verify public pages
    expect(urls).toContain("https://traceiqoffi.vercel.app/contact");
    expect(urls).toContain("https://traceiqoffi.vercel.app/privacy");
    expect(urls).toContain("https://traceiqoffi.vercel.app/terms");
    expect(urls).toContain("https://traceiqoffi.vercel.app/sign-in");
    expect(urls).toContain("https://traceiqoffi.vercel.app/sign-up");

    // Ensure redirects are NEVER in sitemap
    expect(urls).not.toContain("https://traceiqoffi.vercel.app/login");
    expect(urls).not.toContain("https://traceiqoffi.vercel.app/signup");

    // Ensure protected pages are NEVER in sitemap
    expect(urls).not.toContain("https://traceiqoffi.vercel.app/dashboard");
    expect(urls).not.toContain("https://traceiqoffi.vercel.app/mcp");
    expect(urls).not.toContain("https://traceiqoffi.vercel.app/agent");
  });

  it("robots.txt explicitly allows Googlebot on public pages and disallows private routes", () => {
    const robotRules = robots();
    expect(robotRules.sitemap).toBe("https://traceiqoffi.vercel.app/sitemap.xml");

    const rules = Array.isArray(robotRules.rules) ? robotRules.rules : [robotRules.rules];
    const googleBotRule = rules.find((r) => r.userAgent === "Googlebot");
    expect(googleBotRule).toBeDefined();

    const allowed = Array.isArray(googleBotRule?.allow) ? googleBotRule?.allow : [googleBotRule?.allow];
    const disallowed = Array.isArray(googleBotRule?.disallow) ? googleBotRule?.disallow : [googleBotRule?.disallow];

    expect(allowed).toContain("/docs");
    expect(allowed).toContain("/docs*");
    expect(allowed).toContain("/contact");
    expect(disallowed).toContain("/dashboard");
    expect(disallowed).toContain("/mcp");
    expect(disallowed).toContain("/agent");
    expect(disallowed).toContain("/api/");
  });
});
