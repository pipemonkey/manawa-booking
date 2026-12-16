import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pingSupabase } from "../heartbeat";
import { MissingEnvError } from "../supabase-server";

describe("heartbeat: pingSupabase", () => {
  it("queries special_dates with service role credentials and strips trailing slashes", async () => {
    let calledUrl = "";
    let calledMethod = "";
    let calledHeaders: HeadersInit | undefined;

    const mockFetch: typeof fetch = async (input, init) => {
      calledUrl = String(input);
      calledMethod = init?.method ?? "GET";
      calledHeaders = init?.headers;
      return new Response(JSON.stringify([{ date: "2026-12-31" }]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const result = await pingSupabase({
      url: "https://example.supabase.co///",
      serviceRoleKey: "service-role-secret",
      fetchFn: mockFetch,
    });

    assert.equal(result.ok, true);
    assert.ok(!Number.isNaN(Date.parse(result.checkedAt)));
    assert.equal(
      calledUrl,
      "https://example.supabase.co/rest/v1/special_dates?select=date&limit=1",
    );
    assert.equal(calledMethod, "GET");
    assert.deepEqual(calledHeaders, {
      apikey: "service-role-secret",
      Authorization: "Bearer service-role-secret",
      Accept: "application/json",
      "Cache-Control": "no-cache",
    });
  });

  it("throws MissingEnvError when Supabase URL or key is missing", async () => {
    await assert.rejects(
      () => pingSupabase({ url: "", serviceRoleKey: "key" }),
      MissingEnvError,
    );
    await assert.rejects(
      () =>
        pingSupabase({
          url: "https://example.supabase.co",
          serviceRoleKey: "   ",
        }),
      MissingEnvError,
    );
  });

  it("throws when Supabase returns a non-OK status", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response("Service unavailable", { status: 503 });

    await assert.rejects(
      () =>
        pingSupabase({
          url: "https://example.supabase.co",
          serviceRoleKey: "service-role-secret",
          fetchFn: mockFetch,
        }),
      /status 503/,
    );
  });
});
