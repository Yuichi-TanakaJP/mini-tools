import { cookies } from "next/headers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPremiumSessionValue } from "@/lib/premium-auth";
import { loadVisibleYutaiPriceCodes } from "@/app/tools/yutai-candidates/data-loader";
import { GET } from "../route";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/app/tools/yutai-candidates/data-loader", () => ({
  ALL_MONTHS_ID: "all", loadVisibleYutaiPriceCodes: vi.fn(),
}));

const mockedCookies = vi.mocked(cookies);

function request(month = "2026-07") {
  return new Request(`https://mini.example.com/api/yutai/stock-prices?month=${month}`);
}

function setSession(value?: string) {
  mockedCookies.mockResolvedValue({
    get: vi.fn(() => (value ? { value } : undefined)),
  } as never);
}

describe("GET /api/yutai/stock-prices", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(loadVisibleYutaiPriceCodes).mockResolvedValue(new Set(["1000", "1001"]));
    process.env.PREMIUM_ACCESS_SECRET = "test-premium-secret";
    process.env.MARKET_INFO_API_BASE_URL = "https://market.example.com";
    process.env.MARKET_INFO_API_STOCK_PRICES_TOKEN = "server-only-token";
  });

  afterEach(() => {
    delete process.env.PREMIUM_ACCESS_SECRET;
    delete process.env.MARKET_INFO_API_BASE_URL;
    delete process.env.MARKET_INFO_API_STOCK_PRICES_TOKEN;
    vi.unstubAllGlobals();
  });

  it("未ログインでは上流を呼ばず404を返す", async () => {
    setSession();
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(request());

    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("サーバー間token未設定では上流を呼ばず503を返す", async () => {
    setSession(createPremiumSessionValue());
    delete process.env.MARKET_INFO_API_STOCK_PRICES_TOKEN;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(request());

    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("認証後だけBearer token付きで上流のprivate endpointを呼ぶ", async () => {
    setSession(createPremiumSessionValue());
    const payload = {
      schema_version: 1,
      generated_at: "2026-07-20T06:05:04+00:00",
      snapshot_sha256: "a".repeat(64),
      record_count: 3,
      records: [
        { code: "1002", price_status: "available", price_jpy: 999,
          trading_date: "2026-07-17", source: "out-of-scope" },
        { code: "1000", price_status: "available", price_jpy: 100.5,
          trading_date: "2026-07-17", source: "stock-prices/daily/2026-07-17.json#revision=2" },
        { code: "1001", price_status: "not_verified", price_jpy: null, trading_date: null, source: null },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
    await expect(response.json()).resolves.toMatchObject({
      scope_month: "2026-07", snapshot_sha256: "a".repeat(64), success_count: 1,
      records: [
        { code: "1000", price_date: "2026-07-17", price: 100.5,
          source: "stock-prices/daily/2026-07-17.json#revision=2" },
        { code: "1001", status: "not_verified", price: null },
      ],
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(loadVisibleYutaiPriceCodes).toHaveBeenCalledWith("2026-07");
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://market.example.com/stock-prices/by-code/latest");
    expect(options).toMatchObject({
      headers: { Authorization: "Bearer server-only-token" },
      cache: "no-store",
    });
  });

  it("権利月をレスポンス形式に保持し統合株価をキャッシュしない", async () => {
    setSession(createPremiumSessionValue());
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({
        schema_version: 1,
        generated_at: "2026-07-01T00:00:00+00:00",
        snapshot_sha256: "a".repeat(64),
        record_count: 0,
        records: [],
      }))),
    );

    const response = await GET(request("2026-07"));

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("画面が解釈できないschemaは502で拒否する", async () => {
    setSession(createPremiumSessionValue());
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({
        schema_version: 1,
        scope_month: "2026-07",
      }))),
    );

    const response = await GET(request("2026-07"));

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("上流認証エラーをtoken非公開の502へ変換する", async () => {
    setSession(createPremiumSessionValue());
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );

    const response = await GET(request());
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body).toEqual({
      error: "優待株価APIからデータを取得できませんでした。",
      upstreamStatus: 401,
    });
    expect(JSON.stringify(body)).not.toContain("server-only-token");
  });

  it("上流接続失敗をno-storeの502へ変換する", async () => {
    setSession(createPremiumSessionValue());
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));

    const response = await GET(request());

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
