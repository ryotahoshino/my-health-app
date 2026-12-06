// vitest を起動する前に、パスの表記(Windows のドライブレターの大文字小文字)を実体に揃える
// ためのラッパー。
//
// 背景: Windows では、小文字のドライブレター(`c:\...`)から vitest を起動すると、
// ランナー(@vitest/runner)が2つの別モジュールとして読み込まれ、テストの内容と無関係に
// 複数ファイルが起動時エラー(`TypeError: Cannot read properties of undefined (reading 'config')`)
// で失敗する。vitest の既知の問題(vitest-dev/vitest#10812・#11011)で、2026-12 時点で
// 修正は入っていない。シェルやエディタによって cwd の表記が変わるため、起動元に依存せず
// 常に同じ結果になるよう、テストの起動をここに集約する。
//
// **このラッパーはテストの結果を一切変えない。** vitest の終了コードをそのまま返すため、
// 失敗したテストは失敗したまま伝わる(検証は run-vitest.test.ts)。

import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export type VitestInvocation = {
  /** vitest を実行する作業ディレクトリ(表記を正規化したもの)。 */
  cwd: string;
  /** vitest の CLI 本体のパス(表記を正規化したもの)。 */
  cli: string;
};

/**
 * vitest の起動に使うパスを決める。
 * cwd と CLI の**両方**を正規化する必要がある。cwd だけを揃えても、子プロセスに渡す
 * CLI のパスが小文字のままだと、そのパス経由で読み込まれたモジュールが別実体になり
 * 同じ問題が再発する(実測で確認済み)。
 */
export const resolveVitestInvocation = (
  scriptDirectory: string,
  workingDirectory: string,
): VitestInvocation => {
  const normalizedScriptDirectory = realpathSync.native(scriptDirectory);
  return {
    cwd: realpathSync.native(workingDirectory),
    // vitest の CLI は package.json の exports に含まれないため、パッケージの場所から直接たどる。
    cli: realpathSync.native(join(normalizedScriptDirectory, "../node_modules/vitest/vitest.mjs")),
  };
};

const main = (): never => {
  const { cwd, cli } = resolveVitestInvocation(
    dirname(fileURLToPath(import.meta.url)),
    process.cwd(),
  );

  const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
    cwd,
    stdio: "inherit",
  });

  if (result.error) {
    console.error(result.error);
    process.exit(1);
  }

  // シグナルで終了した場合 status は null になる。成功扱いにしないよう 1 を返す。
  process.exit(result.status ?? 1);
};

// テストから import したときは実行しない(起動されたときだけ main を呼ぶ)。
if (
  process.argv[1] &&
  realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url))
) {
  main();
}
