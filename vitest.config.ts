import { defineConfig } from "vitest/config";

// リポジトリ共通の作業スクリプト(テストの起動など)のテスト。
// アプリのテストは apps/* 配下のそれぞれの設定で動かす。
export default defineConfig({
  test: {
    include: ["scripts/**/*.test.ts"],
    // ラッパー経由で vitest を起動する検証を含むため、通常より時間がかかる。
    testTimeout: 60000,
  },
});
