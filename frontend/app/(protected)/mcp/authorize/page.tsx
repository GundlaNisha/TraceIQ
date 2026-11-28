import MCPConsent from "./consent";

export default async function MCPAuthorizationPage({
  searchParams,
}: {
  searchParams: Promise<{ request_id?: string | string[] }>;
}) {
  const { request_id: requestId } = await searchParams;
  if (typeof requestId !== "string" || requestId.length > 128) {
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-xl font-semibold">Authorization request unavailable</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This request is invalid or has expired. Return to your MCP client and try again.
        </p>
      </main>
    );
  }

  return <MCPConsent requestId={requestId} />;
}