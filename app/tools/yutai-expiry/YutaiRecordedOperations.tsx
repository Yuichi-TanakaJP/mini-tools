"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isSyncConfigured } from "@/lib/supabase/config";
import {
  formatRewardAmount,
  parseRewardOperations,
  recentRewardOperationsRange,
  type RewardOperationsPage,
} from "@/lib/yutai/reward-operations";
import styles from "./YutaiHistoryView.module.css";

const operationLabels: ReadonlyMap<string, string> = new Map([
  ["receive", "取得"], ["consume", "利用"], ["convert", "交換"], ["sell", "売却"],
  ["expire", "失効"], ["adjust", "補正"], ["reverse", "取消"], ["transfer", "移動"],
]);

type Client = ReturnType<typeof createSupabaseBrowserClient>;

function OperationsList({ client, owner }: { client: Client; owner: string }) {
  const [range] = useState(recentRewardOperationsRange);
  const [page, setPage] = useState<RewardOperationsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ before: string | null } | null>(null);
  const request = useRef<AbortController | null>(null);

  const load = useCallback(async (before: string | null) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError(null);
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]);
      const { data, error: rpcError } = await client.rpc("stock_notes_list_yutai_reward_operations", {
        p_owner: owner, p_start: range.start, p_end: range.end, p_code: null,
        p_account: null, p_kind: null, p_limit: 25, p_before: before,
      }).abortSignal(signal);
      if (controller.signal.aborted) return;
      if (rpcError) throw rpcError;
      const next = parseRewardOperations(data);
      setPage(current => before && current ? { ...next, items: [...current.items, ...next.items] } : next);
    } catch {
      if (!controller.signal.aborted) setError({ before });
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [client, owner, range]);

  useEffect(() => {
    void load(null);
    return () => request.current?.abort();
  }, [load]);

  return (
    <div className={styles.view} aria-busy={loading}>
      <p>{range.start} 〜 {range.end}（日本時間）</p>
      {loading && <p role="status">{page ? "続きを読み込んでいます…" : "操作履歴を読み込んでいます…"}</p>}
      {error && (
        <div className={styles.filters}>
          <p role="alert">操作履歴を取得できませんでした。</p>
          <button type="button" onClick={() => void load(error.before)}>再読み込み</button>
          {error.before && <button type="button" onClick={() => void load(null)}>最初から読み込み</button>}
        </div>
      )}
      {page?.items.length === 0 && !loading && !error && (
        <p className={styles.empty}>この期間に記録された操作はありません。</p>
      )}
      {page && page.items.length > 0 && (
        <ul className={styles.operationList}>
          {page.items.map(item => (
            <li className={styles.row} key={item.event_id ? `e:${item.event_id}` : `o:${item.operation_id}`}>
              <time className={styles.when} dateTime={item.business_date_jst}>{item.business_date_jst}</time>
              <div className={styles.main}>
                <div className={styles.titleLine}>
                  <strong>{item.reward_title ?? "権利の利用"}</strong>
                  <span className={styles.kind}>{operationLabels.get(item.kind) ?? "その他"}</span>
                  {item.reversed_by_operation_id && <span className={styles.kind}>取消済み</span>}
                </div>
                {(item.stock_code || item.year_month) && (
                  <p>{[item.stock_code, item.year_month && `${item.year_month} 権利分`].filter(Boolean).join(" / ")}</p>
                )}
                {item.actual_usage_value_yen !== null && (
                  <p>利用実績 {formatRewardAmount(item.actual_usage_value_yen, "yen")}</p>
                )}
                {item.sale_proceeds_yen !== null && <p>売却額 {formatRewardAmount(item.sale_proceeds_yen, "yen")}</p>}
                {item.fee_yen !== null && <p>手数料 {formatRewardAmount(item.fee_yen, "yen")}</p>}
              </div>
              <div className={styles.value}>
                {item.native_delta === null
                  ? "増減の記録なし"
                  : formatRewardAmount(item.native_delta, item.native_unit, true, item.benefit_kind)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {page?.nextBefore && !error && (
        <div className={styles.filters}>
          <button type="button" disabled={loading} onClick={() => void load(page.nextBefore)}>続きを表示</button>
        </div>
      )}
    </div>
  );
}

function SignedInOperations() {
  const [client] = useState(createSupabaseBrowserClient);
  const [owner, setOwner] = useState<string | null>();
  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_event, session) => setOwner(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, [client]);

  if (owner === undefined) return <p role="status">ログイン状態を確認しています…</p>;
  if (owner === null) return <p>操作履歴を見るにはログインが必要です。</p>;
  return <OperationsList key={owner} client={client} owner={owner} />;
}

export default function YutaiRecordedOperations() {
  return (
    <section className={styles.view} aria-label="記録済み操作">
      <header className={styles.header}>
        <h2>記録済み操作</h2>
        <p>台帳に保存された取引や利用の履歴です。増減はロットの単位で表示します。</p>
      </header>
      {isSyncConfigured() ? <SignedInOperations /> : <p>操作履歴への接続が設定されていません。</p>}
    </section>
  );
}
