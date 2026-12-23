import { NextResponse } from "next/server";

// Always evaluate at request time; never cache or prerender health results.
export const dynamic = "force-dynamic";

const BACKEND_TIMEOUT_MS = 2000;
const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function backendLivenessUrl(): string | null {
  const base =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8000" : "");
  if (!base) {
    return null;
  }
  try {
    const parsed = new URL(base);
    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      parsed.username ||
      parsed.password
    ) {
      return null;
    }
  } catch {
    return null;
  }
  // Fixed operator-configured backend path; user input is never used here.
  return `${base.replace(/\/+$/, "")}/api/v1/health/liveness`;
}

async function backendIsAlive(): Promise<boolean> {
  const url = backendLivenessUrl();
  if (!url) {
    return false;
  }
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(BACKEND_TIMEOUT_MS),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Public probe for uptime monitors and container health checks.
 * Returns only a coarse status — the backend URL and any upstream
 * response or error detail are never exposed to the caller.
 */
export async function GET() {
  const backendOk = await backendIsAlive();
  return NextResponse.json(
    { status: backendOk ? "ok" : "degraded" },
    {
      status: backendOk ? 200 : 503,
      headers: NO_STORE_HEADERS,
    }
  );
}
