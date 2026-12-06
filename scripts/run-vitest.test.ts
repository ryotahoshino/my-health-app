import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolveVitestInvocation } from "./run-vitest.js";

// このラッパーはテストの起動経路そのものなので、「結果を変えていないこと」を
// 自動で確かめておく。通ってはいけないものが通る状態を防ぐのが目的
// (specs/004-database-migration/research.md #12)。

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const wrapper = join(scriptDirectory, "run-vitest.ts");
// ラッパーは TypeScript のまま Node の型除去で実行する(追加の依存を増やさないため)。
const NODE_TYPESCRIPT_FLAGS = [
  "--experimental-strip-types",
  "--disable-warning=ExperimentalWarning",
];

/**
 * ドライブレターを小文字にする。Windows で問題が起きる入力を再現するための変換で、
 * ドライブレターを持たない環境(CI の Linux)では何も変わらない。
 */
const toLowercaseDriveLetter = (value: string): string => {
  return value.replace(/^([A-Za-z]):/, (_match, drive: string) => `${drive.toLowerCase()}:`);
};

/** 一時ディレクトリに1ファイルだけの vitest プロジェクトを作る。 */
const createProject = (testSource: string): string => {
  const directory = mkdtempSync(join(tmpdir(), "run-vitest-"));
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({ name: "probe", private: true, type: "module" }),
  );
  writeFileSync(join(directory, "probe.test.ts"), testSource, "utf-8");
  return directory;
};

/** ラッパー経由で vitest を実行し、終了コードを返す。 */
const runThroughWrapper = (projectDirectory: string): number | null => {
  const result = spawnSync(
    process.execPath,
    [...NODE_TYPESCRIPT_FLAGS, wrapper, "run", "--root", projectDirectory],
    {
      cwd: projectDirectory,
      encoding: "utf-8",
    },
  );
  return result.status;
};

describe("resolveVitestInvocation", () => {
  it("作業ディレクトリと vitest の CLI の両方のパスを返す", () => {
    const invocation = resolveVitestInvocation(scriptDirectory, process.cwd());

    expect(invocation.cwd).toBeTruthy();
    expect(invocation.cli.endsWith("vitest.mjs")).toBe(true);
  });

  // Windows の小文字のドライブレターが、実体の表記(大文字)に揃うこと。
  // これが揃っていないとランナーが二重に読み込まれる(vitest#10812)。
  //
  // 期待値は被テスト関数を通さず realpathSync.native から直接作る。被テスト関数で
  // 期待値を作ると、正規化が壊れて入力をそのまま返すようになっても期待値も同じように
  // 壊れ、退行を見逃してしまう。
  // 作業ディレクトリと CLI の元(このファイルの位置)の両方を小文字にして渡し、
  // どちらの経路も正規化されることを確かめる(cwd だけでは不十分だったため)。
  it("小文字のドライブレターを実体の表記に正規化する", () => {
    const expectedCwd = realpathSync.native(process.cwd());
    const expectedCli = realpathSync.native(
      join(realpathSync.native(scriptDirectory), "../node_modules/vitest/vitest.mjs"),
    );

    const invocation = resolveVitestInvocation(
      toLowercaseDriveLetter(scriptDirectory),
      toLowercaseDriveLetter(process.cwd()),
    );

    expect(invocation.cwd).toBe(expectedCwd);
    expect(invocation.cli).toBe(expectedCli);
  });
});

describe("ラッパー経由の実行", () => {
  it("成功するテストは終了コード0になる", () => {
    const project = createProject(
      `import { expect, it } from "vitest";\nit("ok", () => { expect(1).toBe(1); });\n`,
    );

    expect(runThroughWrapper(project)).toBe(0);
  });

  // ラッパーが結果を握りつぶしていないことの確認。ここが通らなくなると、
  // 失敗しているのに成功扱いになる危険がある。
  it("失敗するテストは終了コードが0以外になる", () => {
    const project = createProject(
      `import { expect, it } from "vitest";\nit("ng", () => { expect(1).toBe(2); });\n`,
    );

    expect(runThroughWrapper(project)).not.toBe(0);
  });

  it("テストの実行中に例外が投げられた場合も終了コードが0以外になる", () => {
    const project = createProject(
      `import { it } from "vitest";\nit("throws", () => { throw new Error("意図的な失敗"); });\n`,
    );

    expect(runThroughWrapper(project)).not.toBe(0);
  });
});
