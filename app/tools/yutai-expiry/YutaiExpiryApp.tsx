"use client";

import { useState } from "react";
import type { YutaiBenefitSummaryItem } from "../../../lib/yutai/benefit-summary";
import YutaiExpiryDailyView from "./YutaiExpiryDailyView";
import YutaiBenefitListView from "./YutaiBenefitListView";
import YutaiHistoryView, { type YutaiHistoryFocus } from "./YutaiHistoryView";
import YutaiRecordedOperations from "./YutaiRecordedOperations";
import YutaiEntitlementUsagePanel from "./YutaiEntitlementUsagePanel";
import YutaiValuePerformanceView from "./YutaiValuePerformanceView";
import { RewardLedgerV2Workspace } from "./RewardLedgerV2Workspace";
import DatabaseRewardsGate from "./DatabaseRewardsGate";
import styles from "./YutaiExpiryApp.module.css";
import historyStyles from "./YutaiHistoryView.module.css";

type View = "deadline" | "benefits" | "history" | "performance" | "management";

export default function YutaiExpiryApp({ scanEnabled = false }: { scanEnabled?: boolean }) {
  const [view, setView] = useState<View>("deadline");
  const [historyFocus,setHistoryFocus] = useState<YutaiHistoryFocus|null>(null);
  const [historyRefreshVersion,setHistoryRefreshVersion] = useState(0);
  const [showRecordedOperations, setShowRecordedOperations] = useState(false);
  const openHistory = (item:YutaiBenefitSummaryItem) => {
    setShowRecordedOperations(false);
    setHistoryFocus({title:item.title,benefitKey:item.group_key});
    setView("history");
  };
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <div>
          <h1>株主優待期限帳</h1>
          <p>期限・優待一覧・履歴・全体実績・管理を、同じデータから別の見方で確認します。</p>
        </div>
      </header>

      <nav className={styles.tabs} aria-label="優待期限帳の表示">
        <button type="button" role="tab" aria-selected={view === "deadline"} onClick={() => setView("deadline")}>期限</button>
        <button type="button" role="tab" aria-selected={view === "benefits"} onClick={() => setView("benefits")}>優待一覧</button>
        <button type="button" role="tab" aria-selected={view === "history"} onClick={() => {setHistoryFocus(null);setView("history");}}>履歴</button>
        <button type="button" role="tab" aria-selected={view === "performance"} onClick={() => setView("performance")}>実績</button>
        <button type="button" role="tab" aria-selected={view === "management"} onClick={() => setView("management")}>管理</button>
      </nav>

      <div className={styles.content}>
        {view === "deadline" && <YutaiExpiryDailyView onManage={() => setView("management")} />}
        {view === "benefits" && <YutaiBenefitListView onOpenHistory={openHistory} />}
        {view === "history" && (
          <>
            {!historyFocus && (
              <div className={historyStyles.filters} role="group" aria-label="履歴の表示">
                <button type="button" aria-pressed={!showRecordedOperations} onClick={() => setShowRecordedOperations(false)}>優待の履歴</button>
                <button type="button" aria-pressed={showRecordedOperations} onClick={() => setShowRecordedOperations(true)}>記録済み操作</button>
              </div>
            )}
            {showRecordedOperations ? <YutaiRecordedOperations /> : (
              <>
                <YutaiHistoryView focus={historyFocus} onClearFocus={() => setHistoryFocus(null)} refreshVersion={historyRefreshVersion} />
                {!historyFocus && <YutaiEntitlementUsagePanel onSaved={() => setHistoryRefreshVersion(value => value + 1)} />}
              </>
            )}
          </>
        )}
        {view === "performance" && <YutaiValuePerformanceView />}
        {view === "management" && (
          <section className={styles.management}>
            <div className={styles.managementIntro}>
              <h2>管理</h2>
              <p>Lot、Account、状態確認、旧台帳、撮影・画像取込などを扱います。時系列は「履歴」、優待ごとの通算は「優待一覧」、全体の金額実績は「実績」で確認できます。</p>
            </div>
            <RewardLedgerV2Workspace />
            <DatabaseRewardsGate scanEnabled={scanEnabled} />
          </section>
        )}
      </div>
    </main>
  );
}
