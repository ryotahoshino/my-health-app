import { createApp } from "../src/app.js";
import { getTodayDateString } from "../src/schema/today.js";
import { createPostgresDatabase } from "../src/db/postgresClient.js";
import { readDatabaseUrl } from "../src/db/databaseUrl.js";

// 画面が使う主要な操作の応答時間を測る(SC-011 / SC-012)。
// 保存先がネットワーク越しになったことで新たに生じた観点のため、
// GraphQL の経路ごと(createApp が組み立てた fetch)で測る。
//
// 使い方:
//   corepack yarn workspace @my-health-app/server measure:latency
//   IDLE_SECONDS=360 corepack yarn workspace @my-health-app/server measure:latency
//     → 待機を挟み、自動停止からの復帰(コールドスタート)も測る

const REPEAT = 5;

const operations: { name: string; query: string; variables?: Record<string, unknown> }[] = [
  { name: "体重の一覧", query: "{ weightRecords { id date weightKg } }" },
  {
    name: "体重の期間集計(週次)",
    query:
      "query ($period: AggregationPeriod!) { weightTrendAggregate(period: $period) { periodLabel value } }",
    variables: { period: "WEEKLY" },
  },
  {
    name: "トレーニングの一覧(消費カロリーつき)",
    query: "{ trainingSessions { id date totalVolume calorieEstimate { calories } } }",
  },
  {
    name: "歩数の日別集計",
    query:
      "query ($period: AggregationPeriod!) { dailyCalorieSummaries(period: $period) { periodLabel totalCalories } }",
    variables: { period: "DAILY" },
  },
  { name: "食材の一覧", query: "{ foodItems { id name caloriesPer100g } }" },
  {
    name: "体重の記録(更新)",
    query:
      "mutation ($input: UpsertWeightRecordInput!) { upsertWeightRecord(input: $input) { id date weightKg } }",
    variables: { input: { date: "2026-12-05", weightKg: 68.2 } },
  },
];

const app = createApp({
  db: createPostgresDatabase(readDatabaseUrl(process.env)),
  today: getTodayDateString,
});

const measure = async (query: string, variables?: Record<string, unknown>): Promise<number> => {
  const startedAt = performance.now();
  const response = await app.fetch("http://localhost/graphql", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const body = (await response.json()) as { errors?: unknown[] };
  if (body.errors) {
    throw new Error(`クエリが失敗しました: ${JSON.stringify(body.errors)}`);
  }
  return performance.now() - startedAt;
};

const format = (milliseconds: number): string => `${Math.round(milliseconds)}ms`;

const idleSeconds = Number(process.env.IDLE_SECONDS ?? 0);

// 最初のDBアクセスは接続の確立(TLS・認証)を含むため、ウォーム時とは分けて報告する。
const firstDbCall = await measure(operations[0]!.query);
console.log(`最初のDBアクセス(接続確立を含む): ${format(firstDbCall)}`);
console.log("");
console.log(`ウォーム時の応答時間(各${REPEAT}回の中央値 / 最大):`);

let warmWorst = 0;
for (const operation of operations) {
  const samples: number[] = [];
  for (let index = 0; index < REPEAT; index += 1) {
    samples.push(await measure(operation.query, operation.variables));
  }
  samples.sort((a, b) => a - b);
  const median = samples[Math.floor(samples.length / 2)]!;
  const max = samples[samples.length - 1]!;
  warmWorst = Math.max(warmWorst, max);
  console.log(`  ${operation.name}: ${format(median)} / ${format(max)}`);
}
console.log("");
console.log(`ウォーム時の最大: ${format(warmWorst)}(SC-011 の基準は1000ms以内)`);

if (idleSeconds > 0) {
  console.log("");
  console.log(`${idleSeconds}秒待機して、自動停止からの復帰を測ります...`);
  await new Promise((resolve) => setTimeout(resolve, idleSeconds * 1000));
  const coldCall = await measure(operations[0]!.query);
  console.log(`待機後の最初の呼び出し: ${format(coldCall)}(SC-012 の基準は10000ms以内)`);
}

process.exit(0);
