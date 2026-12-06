import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { keepPendingVoucherSale } from "@/lib/yutai/voucher-sale-draft";
import { VoucherSaleForm } from "./VoucherSaleForm";

afterEach(() => vi.unstubAllGlobals());

it("offers receipt recovery on a fully sold lot without submitting another sale", () => {
  const values = new Map<string, string>();
  const sessionStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  vi.stubGlobal("window", { sessionStorage });
  const send = vi.fn();
  vi.stubGlobal("fetch", send);
  keepPendingVoucherSale(sessionStorage, "synthetic-owner", {
    sale: {
      request_id: "synthetic-request", reward_id: "synthetic-reward", expected_reward_revision: 1,
      expected_account_revision: 2, quantity: 1, proceeds_yen: 900,
      buyer: "合成売却先", occurred_on: "2026-12-06",
    },
    confirmation: "synthetic-confirmation",
    remaining: 0,
  });

  const props = { ownerId: "synthetic-owner", rewardId: "synthetic-reward", rewardRevision: 2,
    accountRevision: 3, available: 0, busy: false, reload: async () => true };
  const restored = renderToStaticMarkup(createElement(VoucherSaleForm, props));
  expect(restored).toContain("同じ内容で確定結果を再確認");
  expect(restored).toContain("確定後の残り 0枚");
  expect(renderToStaticMarkup(createElement(VoucherSaleForm, { ...props, ownerId: "another-owner" }))).toBe("");
  expect(send).not.toHaveBeenCalled();
});
