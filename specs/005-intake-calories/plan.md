# Implementation Plan: 食べたものを記録して摂取カロリーを把握する

**Branch**: `005-intake-calories` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-intake-calories/spec.md`

## Summary

食材マスタ(既存の参照データ)から食材を選び、量(g)を入れるだけで摂取記録を登録できるようにする。
記録から摂取カロリーと栄養素(PFC)を算出し、当日の構成を円グラフ、総カロリーの推移を折れ線グラフ
(期間切替つき)で示す。あわせて既存の消費カロリー(トレーニング+歩数)と並べて差分を示す。
ナビゲーションに「カロリー計算」を1画面追加する。

既存の仕組みをそのまま使う部分が多い。

| 使うもの | 既存の資産 |
|---|---|
| 栄養素の参照データ | `food_items`(10品目、100gあたりの kcal・PFC・出典) |
| 期間集計 | `calculatePeriodAggregate` と `sum`(日次・週次・月次。今週・今月は経過分のみ) |
| 消費カロリー | `calculateSessionCalorie` / `calculateStepCalorie` とその算出根拠 |
| 画面の部品 | `Section`・`Surface`・`QueryState`・`EmptyState`・`PeriodSelector`・テーマのトークン |
| データ取得 | `useApi()` の注入、feature ごとの `hooks/`、生成SDK |
| 保存先 | Postgres(マイグレーションSQL + PGlite でのテスト) |

新規に作るのは「摂取記録」のテーブル・リポジトリ・ドメイン関数(1食分の算出)・GraphQL の口・
画面一式と、ナビゲーションへの1項目追加。

## Technical Context

**Language/Version**: TypeScript 5.9 / Node.js 22 / React 19

**Primary Dependencies**: 追加なし。円グラフは既存の `@mui/x-charts`(v7.29.1、MIT)の `PieChart` を使う

**Storage**: Postgres(本番は Neon、テストとローカルは PGlite)。新規テーブル `intake_records` を追加

**Testing**: サーバーは vitest(PGlite 注入)、クライアントは Storybook Interaction Test(a11y 検査つき)と単体テスト

**Target Platform**: SPA(PWA 対応)。画面幅375pxから利用

**Project Type**: monorepo(`apps/client` + `apps/server`)

**Performance Goals**: 画面の主要な取得が1秒以内(004 の SC-011 を踏襲)

**Constraints**:

- 1件の記録に必要な入力は食材と量の2項目(日付は既定値)(憲法 原則XI / SC-001)
- 栄養素の手入力を求めない(原則XI)
- 算出値は計算式・定数・出典を画面で確認できる(原則VII)
- 差分表示では消費側が概算であることを明示し、増減を断定しない(原則VII)
- グラフの情報はグラフなしでも読める(原則I / FR-012・FR-014)
- 見た目はデザイントークン経由のみ。生値は Lint で禁止(原則X)
- 画面幅375pxで横スクロールを発生させない(FR-022 / SC-010)

**Scale/Scope**: 単一利用者。1日あたり数件〜十数件の記録、年間で数千行

## Constitution Check

*GATE: Phase 0 の前に通過必須。Phase 1 の設計後に再確認する。*

| 原則 | 評価 | 根拠 |
|---|---|---|
| I. アクセシビリティ・ファースト | 通過 | 円グラフ・折れ線の内容を数値と表で併記(FR-012・FR-014)。見出しで階層を表し(FR-026)、色のみに依存しない(FR-027)。a11y 検査の違反0件を受け入れ条件にする(FR-028) |
| II. 仕様駆動開発 | 通過 | 憲法 v1.3.0 の改訂で非目標から外し、spec で合意済み。本計画で技術スタックの変更はない |
| III. テスト先行 | 通過 | ドメイン関数の単体テスト、リポジトリとリゾルバのテスト、画面の Interaction Test を実装より先に置く |
| IV. スキーマの一次ソースを一つにする | 通過 | GraphQL は Pothos の code-first のまま。DB スキーマは `migrations/` に追加。栄養素の値は `food_items` を唯一の参照元とし、クライアントに定数を持たない |
| V. 外部I/Oは端に寄せる | 通過 | DB アクセスはリポジトリに閉じ、算出はドメインの純粋関数。クライアントは `useApi()` 経由で、取得・更新はフックに分離 |
| VI. データ層は差し替え可能にする | 通過 | 新規リポジトリも `SqlExecutor` を受け取る既存の形に合わせる |
| VII. 可視化は断定しない | 通過 | 1食分・合計・消費のそれぞれに計算式と定数・出典を添える(FR-009・FR-019)。差分では概算を明示し断定表現を使わない(FR-018・FR-020)。算出不可は0と区別する(FR-021) |
| VIII. 秘匿情報を扱わない | 該当なし | 新しい外部サービス・資格情報を扱わない |
| IX. ブランチ運用 | 通過 | `005-intake-calories` で作業する |
| X. デザインシステムに準拠する | 通過 | 既存のテーマ・`Section`・`Surface` を使い、新しい見た目の規則を持ち込まない(FR-023)。円グラフの系列色はテーマの配色から取る |
| XI. 記録の入力コストを最小に保つ | 通過 | 入力は食材の選択と量のみ(FR-002)。栄養素の手入力なし(FR-002)。記録の修正は削除して再登録(Assumptions) |

**違反**: なし。

### 設計後の再確認(Phase 1 完了時点)

| 原則 | 評価 | 設計上の根拠 |
|---|---|---|
| I | 通過 | [contracts/intake-ui.md](./contracts/intake-ui.md) で、円グラフに数値の併記を必須とし(トグルではなく常時表示)、見出しの階層と検証項目を定めた |
| III | 通過 | 検証手段をすべて `[自動]` として contracts に定義。既存テストへの影響(ナビの項目数)も洗い出した(research #6) |
| IV | 通過 | 栄養素の算出に使う定数は `food_items` の値のみ。クライアント側に栄養素の定数を置かない([contracts/graphql-intake.md](./contracts/graphql-intake.md) 規則4) |
| VII | 通過 | GraphQL の返り値に `calorieEstimate` 相当の算出根拠(計算式・定数・出典)を含める形を契約に定めた |
| XI | 通過 | 入力項目を契約で2項目に固定し、超える変更には spec の合意を要すると明記した |

設計の過程で新たな違反・逸脱は発生していない。

## Project Structure

### Documentation (this feature)

```text
specs/005-intake-calories/
├── plan.md                    # このファイル
├── research.md                 # Phase 0 の調査結果
├── data-model.md               # Phase 1: エンティティとスキーマ
├── quickstart.md               # Phase 1: 動作確認の手順
├── contracts/
│   ├── graphql-intake.md       # GraphQL の口と算出根拠の契約
│   └── intake-ui.md            # 画面構成・グラフの代替・アクセシビリティの契約
├── checklists/
│   └── requirements.md         # 仕様の品質チェックリスト(作成済み)
└── tasks.md                    # /speckit-tasks の出力(このコマンドでは作らない)
```

### Source Code (repository root)

```text
apps/server/
├── migrations/
│   └── 0002_intake_records.sql        # 【新規】摂取記録のテーブル
├── src/
│   ├── domain/intake/
│   │   ├── intakeNutrition.ts         # 【新規】1食分の算出(純粋関数)
│   │   └── intakeSchema.ts            # 【新規】量の検証(Zod)
│   ├── repositories/
│   │   └── intakeRecordRepository.ts  # 【新規】摂取記録の読み書き
│   └── schema/
│       ├── intake.ts                  # 【新規】記録の取得・登録・削除と日別集計
│       └── calorieBalance.ts          # 【新規】摂取と消費の対比(期間集計)
└── schema.graphql                      # 生成物(generate:schema で更新)

apps/client/src/
├── app/AppShell/AppShell.tsx           # ナビゲーションに「カロリー計算」を追加
├── app/AppRoutes.tsx                   # ルートを追加
└── features/intake/
    ├── hooks/                          # 取得・登録・削除・クエリキー
    ├── IntakePage/                     # 画面(フックと表示部品の組み合わせ)
    ├── IntakeForm/                     # 食材の選択 + 量の入力
    ├── IntakeList/                     # その日の記録一覧(算出根拠つき)
    ├── IntakePfcChart/                 # PFC の円グラフ + 数値の併記
    ├── IntakeTrend/                    # 総カロリーの推移(折れ線 + 表)
    └── CalorieBalance/                 # 摂取・消費・差分の対比
```

**Structure Decision**: 既存の構成をそのまま踏襲する。サーバーはドメイン(純粋関数)→リポジトリ→
GraphQL の3層、クライアントは `features/<機能>/` の下に `hooks/` と表示部品を置き、画面は
その組み合わせに留める。新しい置き場所の規則は作らない。

## Complexity Tracking

> Constitution Check に違反がないため、記載は不要。
