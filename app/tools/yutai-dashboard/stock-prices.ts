export type YutaiStockPriceQuote = {
  code: string;
  priceYen: number;
  priceDate: string;
  fetchedAt: string;
  source?: string | null;
};

export type YutaiStockPriceSnapshot = {
  generatedAt: string;
  scopeMonth: string;
  provider: string;
  recordCount: number;
  successCount: number;
  quotes: YutaiStockPriceQuote[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPositiveFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}


export function projectUnifiedYutaiPrices(
  value: unknown, scopeMonth: string, allowedCodes: ReadonlySet<string>,
) {
  if (!isRecord(value) || value.schema_version !== 1 || !Array.isArray(value.records)
    || value.record_count !== value.records.length || value.records.length > 10_000
    || typeof value.generated_at !== "string" || !Number.isFinite(Date.parse(value.generated_at))
    || typeof value.snapshot_sha256 !== "string" || !/^[a-f0-9]{64}$/.test(value.snapshot_sha256)) {
    return null;
  }
  const seen = new Set<string>();
  const records = [];
  let successCount = 0;
  for (const row of value.records) {
    if (!isRecord(row) || typeof row.code !== "string" || !/^[0-9][0-9A-Z]{3,4}$/.test(row.code)
      || seen.has(row.code) || (row.source != null && typeof row.source !== "string")) return null;
    seen.add(row.code);
    if (!allowedCodes.has(row.code)) continue;
    if (row.price_status === "available") {
      if (!isPositiveFiniteNumber(row.price_jpy) || typeof row.trading_date !== "string"
        || !/^\d{4}-\d{2}-\d{2}$/.test(row.trading_date)) return null;
      successCount++;
      records.push({
        code: row.code, status: "ok", price: row.price_jpy, price_date: row.trading_date,
        // Legacy field: use the snapshot timestamp; the original quote date is retained above.
        fetched_at: value.generated_at, source: row.source ?? null,
      });
    } else {
      if (row.price_status !== "not_verified" || row.price_jpy !== null || row.trading_date !== null) {
        return null;
      }
      records.push({ code: row.code, status: "not_verified", price: null, price_date: null, source: null });
    }
  }
  return {
    schema_version: 1, generated_at: value.generated_at, scope_month: scopeMonth,
    provider: "market-info-unified", snapshot_sha256: value.snapshot_sha256,
    record_count: records.length, success_count: successCount, records,
  };
}

export function parseYutaiStockPriceSnapshot(
  value: unknown,
  expected?: { scopeMonth: string; now: Date },
): YutaiStockPriceSnapshot | null {
  if (!isRecord(value) || value.schema_version !== 1 || !Array.isArray(value.records)) return null;
  if (
    typeof value.generated_at !== "string" ||
    typeof value.scope_month !== "string" ||
    typeof value.provider !== "string" ||
    typeof value.record_count !== "number" ||
    typeof value.success_count !== "number"
  ) {
    return null;
  }
  if (expected && value.scope_month !== expected.scopeMonth) return null;

  const quotes: YutaiStockPriceQuote[] = [];
  for (const record of value.records) {
    if (
      !isRecord(record) ||
      record.status !== "ok" ||
      typeof record.code !== "string" ||
      !record.code ||
      !isPositiveFiniteNumber(record.price) ||
      typeof record.price_date !== "string" ||
      typeof record.fetched_at !== "string"
    ) {
      continue;
    }
    if (expected) {
      const priceTime = Date.parse(`${record.price_date}T00:00:00+09:00`);
      const fetchedTime = Date.parse(record.fetched_at);
      // The existing 30-code rotation can take a calendar month. Allow 35 days,
      // while excluding invalid, future, and older successful observations.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(record.price_date)
        || !Number.isFinite(priceTime) || !Number.isFinite(fetchedTime)
        || new Date(priceTime + 9 * 60 * 60 * 1000).toISOString().slice(0, 10) !== record.price_date
        || priceTime > expected.now.getTime() || fetchedTime > expected.now.getTime()
        || expected.now.getTime() - priceTime > 35 * 24 * 60 * 60 * 1000) continue;
    }
    quotes.push({
      code: record.code,
      priceYen: record.price,
      priceDate: record.price_date,
      fetchedAt: record.fetched_at,
      ...(typeof record.source === "string" ? { source: record.source } : {}),
    });
  }

  return {
    generatedAt: value.generated_at,
    scopeMonth: value.scope_month,
    provider: value.provider,
    recordCount: value.record_count,
    successCount: value.success_count,
    quotes,
  };
}

export function buildStockPriceByCode(snapshot: YutaiStockPriceSnapshot | null) {
  return new Map(snapshot?.quotes.map((quote) => [quote.code, quote]) ?? []);
}
