# agents.md（開発者・AIエージェント向けガイド）

このドキュメントは、`MyKanjiTest`（パーソナライズ漢字テストメーカー）のディレクトリ構成、設計方針、および保守・改修時の重要な注意点をまとめたものです。

## ディレクトリ構成

```text
├── public/
│   └── _headers                  # Cloudflare Pages 用セキュリティヘッダ（CSP 等）
├── src/
│   ├── components/
│   │   ├── common/Toast.tsx      # トースト通知（エラー時は自動消去しない）
│   │   ├── editor/
│   │   │   └── QuestionEditorList.tsx  # 編集モード（ルビ切替・インライン編集・1問再生成）
│   │   ├── history/
│   │   │   ├── HistoryTab.tsx          # 履歴一覧・正誤記録・未克服問題ピックアップ
│   │   │   └── RetestModeModal.tsx     # 再テスト方式選択モーダル
│   │   ├── input/
│   │   │   ├── CreateTestTab.tsx       # 作成フォーム（Tab遷移最適化・永続エラーバナー）
│   │   │   └── BulkInputModal.tsx      # 一括テキスト貼り付けモーダル
│   │   ├── preview/
│   │   │   ├── InlineWritingBoxes.tsx  # 書き取り用インラインマス目コンポーネント
│   │   │   ├── PrintSheetPreview.tsx   # A4プレビュー・解答シート・動的@page制御
│   │   │   └── PreviewAndEditTab.tsx   # 編集／印刷プレビュー切替タブ
│   │   └── settings/
│   │       └── SettingsTab.tsx         # API設定・家族プロフィール・JSON入出力
│   ├── services/
│   │   ├── gemini.ts             # Gemini REST API クライアント（Structured Outputs）
│   │   └── storage.ts            # localStorage ラッパー・マイグレーション・最大50件制御
│   ├── styles/
│   │   └── print.css             # 縦書き/横書き・インラインマス目・@media print 制御
│   ├── types/
│   │   └── index.ts              # 全データ型定義
│   ├── utils/
│   │   └── kanjiUtils.ts         # 計算・変換・レイアウト寸法算出ユーティリティ
│   ├── App.tsx                   # ルート状態管理・4タブ構成・再テスト連動
│   ├── index.css                 # Tailwind CSS v4 + print.css インポート
│   └── main.tsx
├── index.html                    # Google Fonts（Klee One / BIZ UDPMincho）読み込み
└── vite.config.ts                # Vite + React + @tailwindcss/vite
```

## 設計上の重要な注意点

### 1. 計算ロジックの集約
- 文字列変換（ひらがな⇔カタカナ）、ルビ表示判定（`shouldShowSegmentRuby`）、一括入力パース、正誤集計、未克服問題抽出、A4印刷レイアウト寸法計算（`calculatePrintLayoutMetrics`）などのロジックは **`src/utils/kanjiUtils.ts`** に集約しています。UIコンポーネント側に同等の計算ロジックを重複実装しないでください。

### 2. 印刷レイアウト・CSS（`print.css` / `PrintSheetPreview.tsx` / `InlineWritingBoxes.tsx`）
縦書き（`writing-mode: vertical-rl`）とブラウザ印刷エンジン（特に Chromium / iOS Safari）の仕様差異による崩れを防ぐため、以下の設計を採用しています。変更時は必ず実ブラウザの印刷プレビューで確認してください。

- **書き取りマス目の `<ruby>` 非依存実装**:
  - `vertical-rl` 内で `<ruby>` に `inline-block` のマス目を入れるとレイアウトが崩れるため、`InlineWritingBoxes` ではラッパーの `writing-mode` を `horizontal-tb` にリセットし、`flex-direction: row-reverse`（縦書き時）で右にルビ・左に縦並びのマス目群を配置しています。
- **解答シートの読み問題ルビの絶対配置**:
  - `<ruby>` や `inline-flex` を使うと、問題文の文字軸がズレたり、縦線（`border-right`）と赤字ルビが重なったりします。そのため、解答シートの読み対象漢字は通常のインライン `span`（`position: relative`）として描画し、赤字ルビは `position: absolute`（縦書き時は `left: 100%`）で縦線の外側に配置しています。
- **Chromium 印刷時のページ押し出し・白紙ページ対策**:
  - 印刷時（`@media print`）はルートコンテナ（`.app-root`, `.app-main`, `.print-preview-outer`, `.print-preview-scaler`）の `flex` や `transform: scale(...)` を解除し、`display: block !important` にしています。
  - `SheetPage` 自体も `display: grid` ではなく `display: block`＋問題本体エリアの明示的な高さ（`bodyHeightMm`）を指定し、ヘッダーだけ1ページ目に残って本体が2ページ目に押し出される現象を防いでいます。
  - プリンタドライバの最小余白も考慮し、`@page { margin: 5mm; }` に対してシート高さを A4縦 `264mm`・A4横 `180mm` に抑え、末尾の白紙（3ページ目）発生を防いでいます。
- **10問超の2段組み**:
  - `vertical-rl` 内で `flex-col` を使うと左右分割になってしまうため、2段組みの枠組み自体は通常方向（`grid-template-rows: 1fr 1fr`）で上下に分割し、各段の内部に `.print-writing-vertical` を適用しています。

### 3. Gemini API 連携（`src/services/gemini.ts`）
- デフォルトモデルは無料枠利用を想定した **`gemini-4-hydrogen`** です。
- `generationConfig.responseSchema` による Structured Outputs を使用しています。
- タイムアウトは **90秒**（`REQUEST_TIMEOUT_MS = 90000`）に設定しています。
- APIエラーは一時的なトーストではなく、作成タブ・プレビュータブ内の永続エラーバナー（閉じるボタン付き）に表示します。

### 4. キーボード操作・UX
- `CreateTestTab.tsx` では、「書き／読み」ボタンと「削除」ボタンに `tabIndex={-1}` を設定し、`Tab` キー1回で次の漢字入力欄へ移動できるようにしています。
- 最後の入力欄で `Tab`（`Shift+Tab` 除く）を押下すると新しい行を末尾に追加し、追加された入力欄へ自動フォーカスします。

### 5. セキュリティ・環境変数
- クライアントサイド完結型のため、ビルド成果物（`dist/`）に `.env` の `GEMINI_API_KEY` を埋め込まないでください（APIキーはユーザーがブラウザの `localStorage` に登録する BYOK 方式です）。
- `.env` ファイルは `.gitignore` で除外されています。Public リポジトリへ機密情報を含めないよう注意してください。
