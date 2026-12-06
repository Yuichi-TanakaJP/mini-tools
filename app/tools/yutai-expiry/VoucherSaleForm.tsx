"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  clearPendingVoucherSale, keepPendingVoucherSale, readPendingVoucherSale,
  type VoucherSale, type VoucherSalePreview,
} from "@/lib/yutai/voucher-sale-draft";
import styles from "./RewardLedgerV2Panel.module.css";

export function VoucherSaleForm({
  ownerId, rewardId, rewardRevision, accountRevision, available, busy, reload,
}: {
  ownerId: string; rewardId: string; rewardRevision: number; accountRevision: number; available: number;
  busy: boolean; reload: () => Promise<boolean>;
}) {
  const [restored] = useState(() => {
    try { return readPendingVoucherSale(window.sessionStorage, ownerId, rewardId); }
    catch { return null; }
  });
  const [preview, setPreview] = useState<VoucherSalePreview | null>(restored);
  const [pending, setPending] = useState<"preview" | "confirm" | null>(null);
  const [uncertain, setUncertain] = useState(Boolean(restored));
  const [message, setMessage] = useState(restored ? "確定結果を同じ内容で再確認してください。" : "");

  function clearStored(sale: VoucherSale) {
    try { clearPendingVoucherSale(window.sessionStorage, ownerId, sale); }
    catch { /* A retained draft can always use the original request again. */ }
  }

  async function send(sale: VoucherSale, confirmation?: string) {
    if (confirmation) {
      try {
        keepPendingVoucherSale(window.sessionStorage, ownerId, {
          sale, confirmation, remaining: preview?.remaining,
        });
      } catch {
        setMessage("再確認用の情報を保存できないため、売却を確定できません。");
        return;
      }
    }
    setPending(confirmation ? "confirm" : "preview");
    setMessage("");
    try {
      const response = await fetch("/api/yutai/voucher-sale", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: sale, confirmation }),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      });
      const data = await response.json();
      if (response.ok && data.outcome === "confirmation_required" && typeof data.confirmation === "string") {
        setPreview({ sale, confirmation: data.confirmation, remaining: data.after?.remaining_quantity });
        return;
      }
      if (response.ok && data.outcome === "saved") {
        setPreview(null);
        setUncertain(false);
        setMessage("売却を記録しました。残高を取得しています。");
        const loaded = await reload().catch(() => false);
        if (loaded) clearStored(sale);
        setMessage(loaded ? "売却を記録しました。" : "売却は記録済みです。残高を再読み込みしてください。");
        return;
      }
      if (data.status === "invalid_confirmation" && uncertain) {
        setMessage("以前の確認値で結果を取得できませんでした。記録済み操作で売却実績を照合してください。");
        return;
      }
      if (data.status === "confirmation_expired" || data.status === "conflict" || data.status === "invalid_confirmation") {
        clearStored(sale);
        setPreview(null);
        setUncertain(false);
        if (data.status === "conflict") await reload().catch(() => false);
        setMessage("残高または確認内容が変わりました。内容を確認して再度プレビューしてください。");
        return;
      }
      if (data.status === "not_found") {
        clearStored(sale);
        setPreview(null);
        setUncertain(false);
        await reload().catch(() => false);
        setMessage("売却対象を確認できませんでした。最新の台帳で対象を選び直してください。");
        return;
      }
      if (data.status === "insufficient_balance" || data.status === "invalid_input") {
        clearStored(sale);
        setPreview(null);
        setUncertain(false);
        setMessage("入力内容を確認してください。数量は利用可能な残高を超えられません。");
        return;
      }
      if (response.status === 401 || response.status === 403 || data.status === "unavailable") {
        if (confirmation) setUncertain(true);
        setMessage("売却記録を利用できません。接続状態を確認してください。");
        return;
      }
      throw new Error("sale_result_unavailable");
    } catch {
      if (confirmation) {
        setUncertain(true);
        setMessage("売却の確定結果を確認できません。同じ内容で再確認してください。");
      } else {
        setMessage("プレビューを取得できませんでした。再試行してください。");
      }
    } finally {
      setPending(null);
    }
  }

  function previewSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || busy || preview || available < 1) return;
    const input = new FormData(event.currentTarget);
    const fee = String(input.get("fee") ?? "").trim();
    void send({
      request_id: crypto.randomUUID(), reward_id: rewardId,
      expected_reward_revision: rewardRevision, expected_account_revision: accountRevision,
      quantity: Number(input.get("quantity")), proceeds_yen: Number(input.get("proceeds")),
      ...(fee ? { fee_yen: Number(fee) } : {}),
      buyer: String(input.get("buyer") ?? "").trim(),
      occurred_on: String(input.get("soldOn") ?? ""),
    });
  }

  if (available < 1 && !preview && !message) return null;

  return <details open={restored ? true : undefined}>
    <summary>売却を記録</summary>
    <form onSubmit={previewSale}>
      <fieldset className={styles.inline} disabled={busy || pending !== null || preview !== null || available < 1}>
        <label>枚数<input name="quantity" type="number" min="1" max={available} step="1" required /></label>
        <label>売却額（円）<input name="proceeds" type="number" min="1" max="1000000" step="1" required /></label>
        <label>手数料（円・任意）<input name="fee" type="number" min="0" max="1000000" step="1" /></label>
        <label>売却先<input name="buyer" maxLength={120} required /></label>
        <label>売却日<input name="soldOn" type="date" required /></label>
        <button type="submit">プレビュー</button>
      </fieldset>
    </form>
    {preview && <div>
      <p>{preview.sale.occurred_on}に{preview.sale.buyer}へ{preview.sale.quantity}枚を{preview.sale.proceeds_yen.toLocaleString("ja-JP")}円で売却</p>
      <p>手数料 {preview.sale.fee_yen === undefined ? "未確認" : `${preview.sale.fee_yen.toLocaleString("ja-JP")}円`}
        {preview.remaining === undefined ? "" : ` / 確定後の残り ${preview.remaining}枚`}</p>
      <div className={styles.actions}>
        <button type="button" disabled={busy || Boolean(pending)} onClick={() => void send(preview.sale, preview.confirmation)}>
          {uncertain ? "同じ内容で確定結果を再確認" : "売却を確定"}
        </button>
        <button type="button" disabled={Boolean(pending) || uncertain} onClick={() => { setPreview(null); setMessage(""); }}>
          入力に戻る
        </button>
      </div>
    </div>}
    <p role="status">{pending === "preview" ? "売却内容を確認中…" : pending === "confirm" ? "売却を記録中…" : message}</p>
  </details>;
}
