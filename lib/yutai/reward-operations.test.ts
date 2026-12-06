import { describe, expect, it } from "vitest";
import { formatRewardAmount, parseRewardOperations, recentRewardOperationsRange } from "./reward-operations";

const eventId = "00000000-0000-4000-8000-000000000002";
const row = {
  event_id: eventId, operation_id: null, kind: "sell",
  business_date_jst: "2026-12-06", reward_title: "優待券",
  stock_code: "130A", year_month: "2026-09", native_unit: "count", benefit_kind: "voucher", native_delta: "-1.00",
  actual_usage_value_yen: null, sale_proceeds_yen: "3800", fee_yen: "0", reversed_by_operation_id: null,
};
const response = {
  outcome: "found", coverage: "recorded_ledger_events_and_entitlement_usage",
  items: [row], next_before: `e:${eventId}`,
};

describe("recorded reward operation history", () => {
  it("retains explicit zero, exact signed decimal text and the cursor", () => {
    expect(parseRewardOperations(response)).toEqual({ items: [row], nextBefore: `e:${eventId}` });
    expect(formatRewardAmount(row.native_delta, "count", true, "voucher")).toBe("−1枚");
    expect(formatRewardAmount("2", "count", true, "goods")).toBe("+2個");
    const legacy = { ...row, benefit_kind: undefined };
    expect(parseRewardOperations({ ...response, items: [legacy] }).items[0].benefit_kind).toBeNull();
    expect(formatRewardAmount("1234.125", "point", true)).toBe("+1,234.125 pt");
    expect(formatRewardAmount("9007199254740993.00", "yen")).toBe("9,007,199,254,740,993円");
    expect(formatRewardAmount("0.00", "yen", true)).toBe("0円");
  });

  it("keeps unknown native units and deltas nullable for standalone usage", () => {
    const standalone = { ...row, kind: "consume", event_id: null, operation_id: eventId,
      native_unit: null, native_delta: null, reward_title: null, actual_usage_value_yen: "1200" };
    expect(parseRewardOperations({ ...response, items: [standalone], next_before: null }).items).toEqual([standalone]);
  });

  it("keeps RPC errors and malformed successful responses separate from an empty history", () => {
    expect(() => parseRewardOperations({ outcome: "invalid_cursor" })).toThrow();
    expect(() => parseRewardOperations({ ...response, items: [{ ...row, native_delta: 1 }] })).toThrow();
    expect(parseRewardOperations({ ...response, items: [], next_before: null })).toEqual({ items: [], nextBefore: null });
  });

  it("uses the inclusive Japanese calendar range across the UTC date boundary", () => {
    expect(recentRewardOperationsRange(new Date("2026-12-05T15:00:00Z")))
      .toEqual({ start: "2025-12-07", end: "2026-12-06" });
  });
});
