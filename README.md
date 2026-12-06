# my-health-app

体重・トレーニング・歩数を記録し、消費カロリーを可視化する個人用ヘルスケアアプリ。
既存のトレーニング記録アプリが使いにくかったため、自分用に作っている。
あわせてアクセシビリティ準拠のUI実装と、業務では扱わないGraphQLの習得も目的とする
([constitution](.specify/memory/constitution.md)参照)。個人利用が前提で、
認証・複数ユーザー対応・本番デプロイは範囲外。

## 技術スタック

- **サーバー**: Node.js 22, TypeScript, GraphQL Yoga, Pothos(code-first schema builder),
  Zod, Postgres(本番は Neon / テストとローカルは PGlite), vitest
- **クライアント**: React 19, Vite, MUI, `@mui/x-charts`, react-hook-form + Zod,
  TanStack Query, GraphQL Code Generator, Storybook(Interaction Test + a11yアドオン),
  vite-plugin-pwa
- **パッケージ管理**: Yarn Berry(Corepack管理、`yarn workspaces`によるモノレポ)

GraphQLスキーマの一次ソースはPothosのcode-first定義のみで、`apps/server/schema.graphql`
はそこから`printSchema()`で書き出すビルド時生成物(手書き・手動編集はしない)。

## セットアップ

### 前提条件

- Node.js 22 以上
- Corepackが有効なこと(`corepack yarn --version` でYarn Berryが動くことを確認。
  グローバルシムの有効化に管理者権限が必要な環境では `corepack yarn <command>` の形で実行する)

### インストール

```bash
# リポジトリルートで一括インストール(apps/client, apps/server 両方)
corepack yarn install
```

### 開発サーバーの起動

初回は保存先の用意が必要(下の「データベース(保存先の起動)」を参照)。
ネットワークなしで試すだけなら `dev:local` を使えば接続情報の設定も不要。

```bash
# サーバーのGraphQLスキーマ(Pothos code-first)からSDLを生成
corepack yarn workspace @my-health-app/server generate:schema

# クライアントの型・フックをSDLから生成
corepack yarn workspace @my-health-app/client codegen

# サーバー起動(接続先は apps/server/.env.local の DATABASE_URL)
corepack yarn dev:server

# ネットワークに接続せずに動かす場合(保存先は apps/server/data/local-pgdata)
corepack yarn workspace @my-health-app/server dev:local

# 別ターミナルでクライアント起動
corepack yarn dev:client

# Storybookの起動(コンポーネント単位の確認用)
corepack yarn storybook
```

`generate:schema` → `codegen` は、サーバー側のGraphQL型を変更するたびに再実行する
(クライアントのコード生成はサーバーの実行中である必要はなく、静的な`schema.graphql`
ファイルのみを入力とする)。

### データベース(保存先の起動)

記録の保存先は Postgres。**インストールするものは無く、Docker も不要**。用途によって3通りの
起動方法がある。

| 用途                     | 保存先                                        | 起動方法                                                  | 接続情報 |
| ------------------------ | --------------------------------------------- | --------------------------------------------------------- | -------- |
| 通常の開発・本番         | Neon(マネージド Postgres、無料プラン)         | `corepack yarn dev:server`                                | 必要     |
| ネットワークなしで動かす | PGlite(プロセス内の Postgres、ファイル永続化) | `corepack yarn workspace @my-health-app/server dev:local` | 不要     |
| テスト                   | PGlite(プロセス内、インメモリ)                | `corepack yarn workspace @my-health-app/server test`      | 不要     |

PGlite は Postgres を WebAssembly にしたもので、サーバーのプロセス内で動く。別途DBを
立てる必要がないため、ネットワークが無い場所でも開発・テストができる。

#### 1. Neon を使う場合(通常の開発・本番)

**初回のみ**: 接続先を用意して、スキーマと固定データを入れる。

```bash
# 1) Neon(https://neon.com)でプロジェクトを作る(無料プラン、カード不要)
#    リージョンは日本から近い Asia Pacific (Singapore) を選ぶ。東京リージョンは無い。
#    リージョンは後から変更できないので最初に決める。

# 2) 接続文字列を apps/server/.env.local に置く(.gitignore 対象。コミットされない)
#    DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=verify-full

# 3) スキーマを適用(未適用のものだけが順に適用される。何度実行しても安全)
corepack yarn workspace @my-health-app/server migrate

# 4) 固定データ(種目マスタ・食材)を投入(何度実行しても重複しない)
corepack yarn workspace @my-health-app/server seed
```

接続文字列は Neon のダッシュボード、または CLI でも取得できる。

```bash
npx neon@latest auth                              # 初回のブラウザ認証
npx neon@latest connection-string <ブランチ名> --project-id <プロジェクトID>
```

`sslmode` は `verify-full` を指定する。Neon が発行する接続文字列は `sslmode=require` だが、
`pg` の次のメジャー版ではこの値の意味が弱い検証に変わるため、現在と同じ強度を明示しておく
(specs/004-database-migration/research.md #10)。

**2回目以降**: 起動するだけでよい。

```bash
corepack yarn dev:server
```

接続情報が未設定・不正な場合は、起動時に環境変数名を含むメッセージで停止する。

無料プランは**5分間アクセスが無いと保存先が自動で停止**し、次の操作で自動的に起きる。
そのため放置後の最初の操作だけ 1〜2秒かかる(実測1.6秒)。2回目以降は数十ミリ秒。
停止中もデータは保持される。

#### 2. ネットワークなしで動かす場合

```bash
corepack yarn workspace @my-health-app/server dev:local
```

接続情報は不要。スキーマの適用と固定データの投入も起動時に自動で行う。
データは `apps/server/data/local-pgdata`(`.gitignore` 対象)に残るので、停止しても次回も使える。
消したいときはこのディレクトリを削除する。

#### 3. スキーマを変更するとき

スキーマは `apps/server/migrations/` の番号付きSQLファイルが唯一の定義元。
アプリの起動時にスキーマは作成されない(共有DBに対して起動のたびにDDLを流さないため)。

- 変更は**新しいファイルを追加**して表す(例: `0002_add_xxx.sql`)。適用済みのファイルは編集しない
- 適用順はファイル名の昇順。1ファイルが1トランザクションで適用され、途中で失敗しても中途半端に残らない
- 適用済みの一覧は `schema_migrations` テーブルが保持する
- 適用は `migrate`(上記)。テストも同じ適用処理でスキーマを作るため、テスト用の定義は別に持たない

#### 応答時間を測る

保存先がネットワーク越しになるため、主要な操作の応答時間を測るスクリプトを用意している。

```bash
corepack yarn workspace @my-health-app/server measure:latency

# 待機を挟んで、自動停止からの復帰も測る
IDLE_SECONDS=360 corepack yarn workspace @my-health-app/server measure:latency
```

## テスト・Lint・フォーマット

```bash
# ドメインロジック・リポジトリ・リゾルバの単体/統合テスト
corepack yarn workspace @my-health-app/server test

# UIコンポーネントのStorybook Interaction Test(a11yチェック含む)
corepack yarn workspace @my-health-app/client test

# Lint・フォーマットチェック(リポジトリ全体)
corepack yarn lint
corepack yarn format:check
```

```bash
# テストの起動ラッパー自体の検証(結果を変えていないことの確認)
corepack yarn test:scripts
corepack yarn typecheck:scripts
```

テストは `scripts/run-vitest.ts` 経由で起動する。Windows では、ドライブレターが小文字
(`c:\...`)のパスから vitest を起動するとランナーが二重に読み込まれ、テストの内容と無関係に
複数ファイルが起動時エラーになる既知の問題があるため(vitest-dev/vitest#10812)、
このラッパーで cwd と vitest の CLI のパスを正規化している。`vitest` を直接呼ぶとこの対策が
効かないので、`test` スクリプト経由で実行する(specs/004-database-migration/research.md #12)。

ラッパーはテストの結果を変えない。終了コードをそのまま返すことを `scripts/run-vitest.test.ts`
で検証しており(失敗するテスト・例外を投げるテストが0以外で終わること)、CI でも実行する。
TypeScript のまま Node の型除去機能で動かすため、追加の依存は要らない。

CI(`.github/workflows/ci.yml`)では、上記に加えてtypecheck・buildも実行する。

## 動作確認

実装後にエンドツーエンドで動作することを確認する手順は
[specs/001-training-calorie-tracking/quickstart.md](specs/001-training-calorie-tracking/quickstart.md)
にまとめている。自動テストで検証できる受け入れ条件(`[自動]`)と、
キーボード操作・スクリーンリーダーなど実機でのみ確認できるもの(`[手動]`)を
区別して記載している。

## ドキュメント

- [プロジェクト憲法](.specify/memory/constitution.md) — 目的・原則・技術スタック・非目標
- [feature spec](specs/001-training-calorie-tracking/spec.md) — 要件・受け入れ条件
- [実装計画](specs/001-training-calorie-tracking/plan.md) — アーキテクチャ・ディレクトリ構成
- [quickstart](specs/001-training-calorie-tracking/quickstart.md) — セットアップ・動作確認手順
