import { describe, expect, it } from "vitest";
import {
  clearPendingVoucherSale, keepPendingVoucherSale, readPendingVoucherSale, type VoucherSalePreview,
} from "./voucher-sale-draft";

function tabStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
    removeItem: (key: string) => { entries.delete(key); },
  };
}

const draft: VoucherSalePreview = {
  sale: {
    request_id: "fixture-request", reward_id: "fixture-lot", expected_reward_revision: 1,
    expected_account_revision: 5, quantity: 2, proceeds_yen: 3800, fee_yen: 0,
    buyer: "合成売却先", occurred_on: "2026-12-06",
  },
  confirmation: "fixture-confirmation",
  remaining: 0,
};

describe("pending voucher sale", () => {
  it("retains the exact request and approval after leaving and reentering the form", () => {
    const storage = tabStorage();
    keepPendingVoucherSale(storage, "owner-1", draft);
    expect(readPendingVoucherSale(storage, "owner-1", "fixture-lot")).toEqual(draft);
    expect(readPendingVoucherSale(storage, "owner-2", "fixture-lot")).toBeNull();
    expect(readPendingVoucherSale(storage, "owner-1", "another-lot")).toBeNull();
    expect(readPendingVoucherSale(tabStorage(), "owner-1", "fixture-lot")).toBeNull();
  });

  it("does not silently lose the saved request when tab storage is disabled", () => {
    const unavailable = { setItem: () => { throw new Error("blocked"); } };
    expect(() => keepPendingVoucherSale(unavailable, "owner-1", draft)).toThrow("blocked");
  });

  it("clears only the resolved request and preserves a later request on the same lot", () => {
    const storage = tabStorage();
    keepPendingVoucherSale(storage, "owner-1", draft);
    const later = { ...draft, sale: { ...draft.sale, request_id: "later-request" } };
    keepPendingVoucherSale(storage, "owner-1", later);
    clearPendingVoucherSale(storage, "owner-1", draft.sale);
    expect(readPendingVoucherSale(storage, "owner-1", "fixture-lot")).toEqual(later);
    clearPendingVoucherSale(storage, "owner-1", later.sale);
    expect(readPendingVoucherSale(storage, "owner-1", "fixture-lot")).toBeNull();
  });
});
