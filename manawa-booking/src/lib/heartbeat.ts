import { MissingEnvError } from "./supabase-server";

export interface HeartbeatOptions {
  url?: string;
  serviceRoleKey?: string;
  fetchFn?: typeof fetch;
}

export interface HeartbeatResult {
  ok: true;
  checkedAt: string;
}

/**
 * Executes a lightweight read-only PostgREST query against Supabase
 * so free-tier projects register database activity and avoid 7-day pausing.
 */
export async function pingSupabase(
  options: HeartbeatOptions = {},
): Promise<HeartbeatResult> {
  const url = (options.url ?? process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const serviceRoleKey = (
    options.serviceRoleKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  )?.trim();

  if (!url || !serviceRoleKey) {
    throw new MissingEnvError(
      "Supabase env vars are missing. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in manawa-booking/.env.local (or Cloudflare Worker secrets).",
    );
  }

  const normalizedUrl = url.replace(/\/+$/, "");
  const fetchFn = options.fetchFn ?? fetch;

  const response = await fetchFn(
    `${normalizedUrl}/rest/v1/special_dates?select=date&limit=1`,
    {
      method: "GET",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: "application/json",
        "Cache-Control": "no-cache",
      },
    },
  );

  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 200);
    throw new Error(
      `Supabase heartbeat failed with status ${response.status}${detail ? `: ${detail}` : ""}`,
    );
  }

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
  };
}
