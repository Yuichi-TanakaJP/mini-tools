import { expect, test } from "@playwright/test";

test("recorded operations retry, show signed values, and paginate without replacing V1 history", async ({ page, context }) => {
  const owner = "00000000-0000-4000-8000-000000000001";
  const eventId = "00000000-0000-4000-8000-000000000002";
  const nextId = "00000000-0000-4000-8000-000000000003";
  const cursor = `e:${eventId}`;
  const stamp = "2026-12-06T01:00:00Z";
  const token = [Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
    Buffer.from(JSON.stringify({ sub: owner, exp: 4_000_000_000, role: "authenticated" })).toString("base64url"),
    "synthetic"].join(".");
  const session = { access_token: token, refresh_token: "synthetic", expires_at: 4_000_000_000, expires_in: 3600,
    token_type: "bearer", user: { id: owner, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} } };
  await context.addCookies([{ name: "sb-yutai-test-auth-token", value: `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`,
    url: "http://127.0.0.1:3146" }]);
  const requests: Array<Record<string, unknown>> = [];
  await page.route("https://yutai-test.supabase.co/**", async route => {
    const url = route.request().url();
    if (url.includes("/auth/")) return route.fulfill({ json: session.user });
    if (url.endsWith("stock_notes_get_yutai_reward_history_v1")) {
      return route.fulfill({ json: { schema_version: 1, as_of: stamp, items: [], next_before: null } });
    }
    if (url.endsWith("stock_notes_list_yutai_reward_operations")) {
      const args = route.request().postDataJSON();
      requests.push(args);
      if (requests.length === 1 || requests.length === 3) {
        return route.fulfill({ status: 503, json: { message: "synthetic retry" } });
      }
      const older = args.p_before === cursor;
      return route.fulfill({ json: {
        outcome: "found", coverage: "recorded_ledger_events_and_entitlement_usage", next_before: older ? null : cursor,
        items: [{ event_id: older ? nextId : eventId, operation_id: null, kind: older ? "receive" : "sell",
          business_date_jst: "2026-12-06", reward_title: "合成優待券", stock_code: "130A", year_month: "2026-09",
          native_unit: "count", benefit_kind: older ? "goods" : "voucher",
          native_delta: older ? "2" : "-1.00", sale_proceeds_yen: older ? null : "3800",
          fee_yen: older ? null : "0", actual_usage_value_yen: null, reversed_by_operation_id: null }],
      } });
    }
    return route.fulfill({ json: {} });
  });

  await page.goto("/tools/yutai-expiry");
  await page.getByRole("tab", { name: "履歴" }).click();
  await expect(page.getByText("利用 0件")).toBeVisible();
  expect(requests).toEqual([]);
  await page.getByRole("button", { name: "記録済み操作" }).click();
  await expect(page.getByText("操作履歴を取得できませんでした。")).toBeVisible();
  await page.getByRole("button", { name: "再読み込み" }).click();
  await expect(page.getByText("−1枚")).toBeVisible();
  await expect(page.getByText("売却額 3,800円")).toBeVisible();
  await expect(page.getByText("手数料 0円")).toBeVisible();
  await page.getByRole("button", { name: "続きを表示" }).click();
  await expect(page.getByText("操作履歴を取得できませんでした。")).toBeVisible();
  await expect(page.getByText("−1枚")).toBeVisible();
  await page.getByRole("button", { name: "再読み込み" }).click();
  await expect(page.getByText("+2個")).toBeVisible();
  await expect(page.getByText("−1枚")).toBeVisible();
  expect(requests.map(request => request.p_before)).toEqual([null, null, cursor, cursor]);
  expect(requests.every(request => request.p_owner === owner)).toBe(true);
  expect(requests[0]).toEqual(requests[1]);
  expect(requests[2]).toEqual(requests[3]);
  await page.getByRole("button", { name: "優待の履歴" }).click();
  await expect(page.getByText("利用 0件")).toBeVisible();
});
