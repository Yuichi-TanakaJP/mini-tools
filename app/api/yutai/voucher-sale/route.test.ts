import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, fetchUpstream } = vi.hoisted(() => ({
  getUser: vi.fn(),
  fetchUpstream: vi.fn(),
}));
vi.mock("@/lib/supabase/config", () => ({ isSyncConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser } }),
}));

import { POST } from "./route";

const origin = "https://mini-tools.example";
const payload = { request: { request_id: "test-request" } };

function request(input = payload, source = origin) {
  return new Request(`${origin}/api/yutai/voucher-sale`, {
    method: "POST",
    headers: { origin: source, "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

describe("voucher sale proxy", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("STOCK_NOTES_OWNER_USER_ID", "c9c04be7-df39-4931-904b-b640958b7f76");
    vi.stubEnv("STOCK_NOTES_YUTAI_REST_WRITE_TOKEN", "fixture-credential");
    vi.stubEnv("STOCK_NOTES_API_BASE_URL", "https://stock-notes.example");
    getUser.mockResolvedValue({
      data: { user: { id: "c9c04be7-df39-4931-904b-b640958b7f76" } },
    });
    vi.stubGlobal("fetch", fetchUpstream);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("blocks cross-origin requests before resolving identity", async () => {
    expect((await POST(request(payload, "https://someone-else.example"))).status).toBe(403);
    expect(getUser).not.toHaveBeenCalled();
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("requires a verified session for the configured owner", async () => {
    getUser.mockResolvedValueOnce({ data: { user: null }, error: new Error("signed out") });
    expect((await POST(request())).status).toBe(401);
    getUser.mockResolvedValueOnce({ data: { user: { id: "other-user" } } });
    expect((await POST(request())).status).toBe(403);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("fails closed when the upstream cannot be used securely", async () => {
    vi.stubEnv("STOCK_NOTES_API_BASE_URL", "http://stock-notes.example");
    expect((await POST(request())).status).toBe(503);
    expect(fetchUpstream).not.toHaveBeenCalled();
  });

  it("forwards exactly the approved payload and limits the returned fields", async () => {
    fetchUpstream.mockResolvedValueOnce(Response.json({
      outcome: "confirmation_required", confirmation: "preview-token",
      before: { remaining_quantity: 2, private_field: "ignored" },
      after: { remaining_quantity: 1 }, debug: "ignored",
    }));
    const preview = await POST(request());
    expect(preview.headers.get("cache-control")).toBe("private, no-store");
    expect(await preview.json()).toEqual({
      outcome: "confirmation_required", confirmation: "preview-token",
      before: { remaining_quantity: 2 }, after: { remaining_quantity: 1 },
    });
    const commit = { ...payload, confirmation: "preview-token" };
    fetchUpstream.mockResolvedValueOnce(Response.json({
      outcome: "saved", operation_id: "test-event", replayed: true, debug: "ignored",
    }));
    expect(await (await POST(request(commit))).json()).toEqual({
      outcome: "saved", operation_id: "test-event", replayed: true,
    });
    const [target, init] = fetchUpstream.mock.calls[1];
    expect(String(target)).toBe("https://stock-notes.example/yutai/rewards/sales");
    expect(init.redirect).toBe("error");
    expect(JSON.parse(init.body)).toEqual(commit);
  });

  it("preserves meaningful conflicts and sanitizes an interrupted result", async () => {
    fetchUpstream.mockResolvedValueOnce(Response.json({ status: "conflict", debug: "ignored" }, { status: 409 }));
    const conflict = await POST(request());
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ status: "conflict" });
    fetchUpstream.mockRejectedValueOnce(new Error("server details"));
    const unavailable = await POST(request());
    expect(unavailable.status).toBe(502);
    expect(await unavailable.json()).toEqual({ status: "upstream_unavailable" });
  });
});
