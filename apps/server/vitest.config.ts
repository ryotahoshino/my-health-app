import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";

// Vitestは内部でVite(vite-node)の解決アルゴリズムを使うため、素のNodeの
// require解決と食い違い、"graphql"パッケージが2つの別モジュールとして
// 読み込まれることがある(graphql-js自身が警告している既知のdual package
// hazard)。builder.toSchema()が返すGraphQLSchemaと、テストがimportする
// graphql/GraphQLSchemaが別インスタンス扱いになりinstanceofが失敗するため、
// 解決先を1本化する。
const require = createRequire(import.meta.url);

export default defineConfig({
  resolve: {
    alias: {
      graphql: require.resolve("graphql"),
    },
  },
  test: {
    // PGlite のインスタンス起動(WASM の Postgres の立ち上げ)は環境によって数秒かかり、
    // 既定の5秒では最初のテストがタイムアウトする。起動を待てる余裕を持たせる
    // (specs/004-database-migration/research.md #3)。
    testTimeout: 30000,
    hookTimeout: 30000,
  },
  // 依存のキャッシュはこのワークスペース専用の場所に置く。既定ではモノレポの
  // ルート(node_modules/.vite)をクライアントと共有してしまい、キャッシュが
  // 混ざるとテストの中身とは無関係に全ファイルが起動時エラー
  // (Cannot read properties of undefined (reading 'config'))になることがある。
  cacheDir: "./node_modules/.vite",
});
