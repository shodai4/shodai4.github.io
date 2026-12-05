# お小遣い家計簿（個人用）

夫婦のグループLINEに「翔 -1500 コーナン」のように送るだけで、今月の各自のお小遣い残高を管理する個人用アプリ。

- Web画面: https://shodai4.com/kakeibo/
- LINE Webhook: https://xxzmrdfroqeflfgszgls.supabase.co/functions/v1/kakeibo/line
- 構成: GitHub Pages（画面）＋ Supabase（PostgreSQL・Edge Function）。維持費0円。
- テーブルはすべて `kakeibo_` プレフィックス。既存テーブル（territory_* / date_plans / products / pro_access_codes）には触れない。

## 計算ルール

1. 月ごとに「給料」と「諸経費（固定費）」を入力する。諸経費は前月からワンタップで引き継げる（同じ項目名は重複しない）。
2. お小遣い枠 = `(給料 − 諸経費の合計) × 10%`（1円未満切り捨て、マイナスは0）。翔・萌それぞれ同額。
3. 残高 = お小遣い枠 ＋ 記録の合計。
   - `翔 -1500 コーナン` → 翔の残高から1,500円引く（本来お小遣いで買うものを家計で払った）
   - `翔 +1500 スーパー` → 翔の残高に1,500円足す（本来家計で買うものを自分のお小遣いで立て替えた）

## LINEの使い方

| 送信例 | 動作 |
|---|---|
| `翔 -1500 コーナン` / `萌 ＋８００円 カフェ` | 記録して「翔 残り 13,500円（コーナン -1,500円）」と返信 |
| `残高` `いまいくら` `メニュー` `入力` | 翔・萌の残高とWeb画面ボタン（Flexメッセージ）を返信 |
| `取り消し` `戻す` | 直前の1件を取り消して最新残高を返信 |
| その他の雑談 | 何も返信しない（200 OKのみ） |

全角/半角の数字・記号・スペース、カンマ、円の有無は自動で吸収する。

## 初期設定（初回のみ）

### 1. Supabase（適用済み）

- SQL `schema.sql` を Management API または SQL Editor で実行（適用済み）。
- 初期PINは `kakeibo_admin_set_pin('xxxxxx')` で設定（適用済み）。Web画面の「PIN」から変更できる。
- Edge Function のデプロイ:

```bash
SUPABASE_ACCESS_TOKEN=... supabase functions deploy kakeibo \
  --remote=xxzmrdfroqeflfgszgls --no-verify-jwt --use-api
```

### 2. LINE Developers（翔大さんが行う）

1. https://developers.line.biz/ にログインし、プロバイダーを選択 →「Messaging API」チャネルを新規作成（例: お小遣い家計簿）。
2. チャネル基本設定の **チャネルシークレット** と、Messaging API設定の **チャネルアクセストークン（長期）** を控える。
3. Messaging API設定 → Webhook URL に次を設定し、「Webhookの利用」をオン、応答メッセージはオフ。
   `https://xxzmrdfroqeflfgszgls.supabase.co/functions/v1/kakeibo/line`
4. 「グループトークへの参加」をオン（LINE Official Account Manager → 設定 → 応答設定）。
5. 夫婦のグループLINEにこの公式アカウントを招待する。
6. Supabase の Secrets に値を入れる（下記コマンド、またはDashboardの Edge Functions → Secrets）。

```bash
supabase secrets set KAKEIBO_LINE_CHANNEL_SECRET=... KAKEIBO_LINE_ACCESS_TOKEN=... \
  --project-ref xxzmrdfroqeflfgszgls
```

未設定でもWeb画面とWebhookのデプロイは動く（Webhookは `{"ok":true,"line":"unconfigured"}` を返し、記録はしない）。

## 環境変数（Supabase Secrets）

| 名前 | 用途 |
|---|---|
| `KAKEIBO_LINE_CHANNEL_SECRET` | Webhookの署名検証。未設定ならLINE処理は行わない |
| `KAKEIBO_LINE_ACCESS_TOKEN` | Reply APIの送信。未設定なら記録だけ行い返信はしない |
| `KAKEIBO_SITE_URL` | 返信するWeb画面URL（既定 `https://shodai4.com/kakeibo/`） |
| `KAKEIBO_ALLOWANCE_RATE` | お小遣い率（既定 0.1） |

## テスト

```bash
node --test tests/                      # パース・計算・認証まわりの単体テスト（15件）
KAKEIBO_PIN=... node scripts/e2e-api.mjs    # デプロイ済みAPIのE2E（24項目）
KAKEIBO_PIN=... KAKEIBO_LINE_TEST_SECRET=... node scripts/e2e-line.mjs  # LINE Webhook E2E（17項目）
```

LINE E2E はテスト用のシークレットを一時的に `KAKEIBO_LINE_CHANNEL_SECRET` に入れて署名付きリクエストを送る。終わったら `supabase secrets unset KAKEIBO_LINE_CHANNEL_SECRET` で消す。

## セキュリティ

- PINは bcrypt（pgcrypto）で保存。10分間に8回失敗すると一時ロック。
- ログイン後のトークンは90日有効。PINを変えると全セッション失効。
- 全テーブルでRLS有効・ポリシーなし。anon/authenticated からは読めず、service_role（Edge Function）だけが触る。
- 画面は `noindex, nofollow`。サイト内のどこからもリンクしない。
