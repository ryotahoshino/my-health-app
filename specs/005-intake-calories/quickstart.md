# Quickstart: 食べたものを記録して摂取カロリーを把握する

**Date**: 2026-12-06 | **Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

動作確認の手順。自動で確認できるものは `[自動]`、画面を見る必要があるものは `[手動]`。

## 前提

- Node.js 22 / Corepack 有効
- 保存先の用意が済んでいること(README の「データベース(保存先の起動)」を参照)
  - Neon を使う場合: `apps/server/.env.local` の `DATABASE_URL`
  - ネットワークなしで試す場合: `corepack yarn workspace @my-health-app/server dev:local`

## 1. スキーマの適用

```bash
corepack yarn workspace @my-health-app/server migrate
corepack yarn workspace @my-health-app/server seed
```

期待する結果:

- `[自動]` 新しい変更(`0002_intake_records.sql`)が適用され、2回目は0件で終わる
- `[自動]` 固定データ(食材マスタ)が入っている(摂取記録の参照先として必要)

## 2. GraphQL の型の再生成

```bash
corepack yarn workspace @my-health-app/server generate:schema
corepack yarn workspace @my-health-app/client codegen
```

期待する結果:

- `[自動]` `apps/server/schema.graphql` に摂取記録の操作が追加され、**既存の操作に差分が出ない**
- `[自動]` クライアントの生成型が更新され、既存部分に差分が出ない(contracts/graphql-intake.md 規則8)

## 3. 自動テスト

```bash
corepack yarn workspace @my-health-app/server test
corepack yarn workspace @my-health-app/client test
corepack yarn lint
corepack yarn format:check
corepack yarn workspace @my-health-app/server typecheck
corepack yarn workspace @my-health-app/client typecheck
```

期待する結果:

- `[自動]` 追加したドメイン関数・リポジトリ・スキーマ層のテストが成功する
- `[自動]` 追加した画面のストーリーが成功し、アクセシビリティ検査の違反が0件
- `[自動]` 既存のテストがすべて成功する(ナビの項目数を4→5に更新したものを含む)
- `[自動]` Lint エラー0件(見た目の生値の直接記述が無いこと)

## 4. 画面の通し確認

```bash
corepack yarn dev:server   # 別ターミナル
corepack yarn dev:client
```

手動シナリオ:

1. `[手動]` ナビゲーションに「カロリー計算」があり、選ぶと画面に移動できる(US1)
2. `[手動]` 食材を選び量を入れて保存すると、一覧に1件増え、合計カロリーが増える(US1 シナリオ1)
3. `[手動]` 同じ食材を別の量でもう一度保存すると、2件として並ぶ(US1 シナリオ2)
4. `[手動]` 1件削除すると、一覧から消えて合計が減る(US1 シナリオ3)
5. `[手動]` 記録の行に、食材名・量・100gあたりの値・計算式・出典が出ている(US1 シナリオ5)
6. `[手動]` 量を空のまま保存すると、保存されず理由が表示される(US1 シナリオ6)
7. `[手動]` PFC の円グラフが表示され、同じ内容が数値と割合でも読める(US2 シナリオ1・2)
8. `[手動]` 記録を全部消すと、円グラフの代わりに記録がない旨が出る(US2 シナリオ3)
9. `[手動]` 複数日の記録を入れ、日次・週次・月次を切り替えると推移が変わる(US3 シナリオ1・2)
10. `[手動]` 推移を表形式に切り替えて同じ値が読める(US3 シナリオ4)
11. `[手動]` トレーニングと歩数の記録がある日で、摂取・消費・差分が並び、**消費が概算である旨**が出ている(US4 シナリオ1・2)
12. `[手動]` 体重が未記録の日は、差分が算出できない旨になり 0 と表示されない(US4 シナリオ4)
13. `[手動]` 文言に体重の増減を断定する表現がない(US4 シナリオ5)
14. `[手動]` 画面幅375pxで横スクロールが出ない(SC-010)

## 5. 入力コストの確認(SC-001)

- `[手動]` 当日の記録を1件追加するのに、**食材の選択と量の入力だけ**で完了する
  (日付を触らずに保存できる)。操作数を数えて記録する

## 6. 応答時間の確認(任意)

```bash
corepack yarn workspace @my-health-app/server measure:latency
```

- `[自動]` 追加した操作を含め、主要な取得の応答が1秒以内に収まる(004 の SC-011 を踏襲)
- 計測スクリプトに摂取関連の操作を追加した場合は、その結果を research に追記する
