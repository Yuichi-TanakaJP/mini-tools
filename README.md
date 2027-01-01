# mini-tools

サクッと使えるミニツール集です。`Next.js (App Router)` で実装されています。

## 現在のツール

- 合計計算: `/tools/total`
  - 1行ごとの数字入力から合計を計算
- 文字数カウント: `/tools/charcount`
  - 文字数、スペース/改行除外文字数、X 140/280 残りを表示
- 株主優待期限帳: `/tools/yutai-expiry`
  - 優待期限・使用済み状態・検索・並び替え・JSON入出力
- 優待銘柄メモ帳: `/tools/yutai-memo`
  - 権利月、タグ、任期条件、優先度、メモ管理

実装参照:

- `app/page.tsx`
- `app/tools/total/page.tsx`
- `app/tools/charcount/page.tsx`
- `app/tools/yutai-expiry/ToolClient.tsx`
- `app/tools/yutai-memo/ToolClient.tsx`

## 技術スタック

- Next.js
- React
- TypeScript
- next-pwa
- qrcode.react

参照: `package.json`, `next.config.js`, `public/manifest.webmanifest`

## セットアップ

```bash
npm install
npm run dev
```

開発サーバー起動後、`http://localhost:3000` を開いて確認します。

## npm scripts

- `npm run dev`: 開発サーバー起動（webpack）
- `npm run build`: 本番ビルド
- `npm run start`: 本番モード起動
- `npm run lint`: ESLint 実行

参照: `package.json`

## 実行環境の基準（確認済み）

- CI（GitHub Actions）は `Node.js 20` を使用
- 参照: `.github/workflows/ci.yml`

## 環境変数

コード上で参照している公開環境変数:

- `NEXT_PUBLIC_GA_ID`
  - GA 設定に使用
  - 参照: `app/layout.tsx`
- `NEXT_PUBLIC_SITE_URL`
  - 共有URL（QR/コピー/SNS）の基準URLに使用
  - 参照: `components/ShareButtons.tsx`
- `MARKET_INFO_API_BASE_URL`
  - market tools の標準取得入口
  - 対象 endpoint:
    - `/topix33/manifest`
    - `/topix33/{date}`
    - `/nikkei/manifest`
    - `/nikkei/{date}`
    - `/ranking/manifest`
    - `/ranking/{date}`
    - `/yutai/manifest`
    - `/yutai/monthly/{yearMonth}`
    - `/nikko/credit`
    - `/market-calendar/jpx-closed`
    - `/earnings-calendar/overseas/latest`
    - `/earnings-calendar/overseas/manifest`
    - `/earnings-calendar/overseas/monthly/{yearMonth}`
  - `jpx-closed` の response shape は従来の thin JSON と互換
  - `as_of_date`, `from`, `to`, `days[]`
  - `days[]` は `date`, `market_closed`, `label`
  - `earnings-calendar/overseas` は `manifest + monthly` を主導線として使い、`latest` は補助表示に使う
  - production では未設定時や取得失敗時に同梱 JSON / sample fallback を自動表示しない
  - 非 production では開発確認用に同梱 JSON / sample fallback を使う
  - production で明示的に fallback を使う場合のみ `MINI_TOOLS_ENABLE_LOCAL_DATA_FALLBACK=1` を設定する
  - 参照:
    - `app/tools/topix33/data-loader.ts`
    - `app/tools/nikkei-contribution/data-loader.ts`
    - `app/tools/stock-ranking/data-loader.ts`
    - `app/tools/yutai-candidates/data-loader.ts`
    - `app/tools/earnings-calendar/data-loader.ts`
    - `lib/jpx-market-closed.ts`
- `MARKET_INFO_API_STOCK_PRICES_TOKEN`（優待株価の銘柄別統合API用）
- `MARKET_INFO_API_YUTAI_STOCK_PRICES_TOKEN`（既存の優待公式条件用）
  - `/api/yutai/launch-display` が既存の公式条件APIを呼ぶサーバー間Bearer token
  - `NEXT_PUBLIC_`を付けず、ブラウザーコード・HTML・ログへ渡さない

Vercel では次の env を設定しておく運用を推奨します。

- `NEXT_PUBLIC_SITE_URL`
- `MARKET_INFO_API_BASE_URL`
- `MARKET_INFO_API_STOCK_PRICES_TOKEN`（優待株価を使う場合）
- `MARKET_INFO_API_YUTAI_STOCK_PRICES_TOKEN`（優待公式条件を使う場合）
- `NEXT_PUBLIC_GA_ID`（GA を使う場合のみ）

これらは公開 URL や公開 ID 用であり、アクセスキーや secret のような機密情報は含めません。

`.env.local.example` に値なしの雛形キーを置いています。必要に応じて `.env.local` を作成して値を設定してください。

## データ保存（ローカル）

このプロジェクトの主要データはブラウザ `localStorage` に保存されます。

- 合計計算: `mini_tools_total_lines_v1`
- 文字数カウント: `mini_tools_charcount_text_v1`
- 株主優待期限帳: `mini-tools:benefits:v2`
  - 旧キー互換あり: `benefits-tracker-items-v1`, `benefits-tracker-items`, `mini-tools:benefits`
- 優待銘柄メモ帳:
  - `yutai_memo_items_v1`
  - `yutai_memo_tags_v1`
  - `yutai_memo_migrated_tags_v1`

参照:

- `app/tools/total/page.tsx`
- `app/tools/charcount/page.tsx`
- `app/tools/yutai-expiry/benefits/store.ts`
- `app/tools/yutai-memo/storage.ts`

## 共有と計測

- 共有ボタン（X / Facebook / Email / Copy / QR）
- `NEXT_PUBLIC_GA_ID` が設定されている場合に Google Analytics を有効化

参照:

- `components/ShareButtons.tsx`
- `lib/analytics.ts`
- `app/layout.tsx`

## docs

- docs 全体案内: `docs/index.md`
- QR共有URL仕様: `docs/share-url-spec.md`
- 意思決定ログ: `docs/decision-log/`
- 作業ログ: `docs/devlog/`

## To verify

### Entry points / CLI behavior

- ホスティング環境での実運用コマンド（`npm run start` を使うか、プラットフォーム既定か）
  - 確認先: デプロイ設定（ホスティング側設定）

## CIの対象と更新

[CI対象ファイルと更新手順](docs/specs/cross-cutting/ci-scope-policy.md)。新規ファイルの扱い、除外リストの更新担当、PR差分と古い実行のキャンセル、利用上限中の検証記録を説明しています。
