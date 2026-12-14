// Generates a deterministic aggregate-cohort CSV for the load benchmark.
// One row is one (month, cohort, plan) cell, matching the documented contract.
// 60 months x 60 cohorts x 20 plans = 72,000 rows.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "tmp");
mkdirSync(outDir, { recursive: true });

const months = [];
for (let year = 2020; year <= 2024; year += 1) {
  for (let month = 1; month <= 12; month += 1) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
  }
}
const cohorts = months.slice(0, 60);
const plans = Array.from({ length: 20 }, (_, i) => `Plan ${String(i + 1).padStart(2, "0")}`);

const rows = ["month,cohort,plan,accounts,mrr,churned_accounts"];
let state = 7;
const next = () => {
  state = (state * 1103515245 + 12345) % 2147483648;
  return state / 2147483648;
};

for (const month of months) {
  for (const cohort of cohorts) {
    for (const plan of plans) {
      const base = 20 + Math.floor(next() * 400);
      const price = 29 + Math.floor(next() * 170);
      const churned = Math.floor(base * next() * 0.08);
      rows.push(`${month},${cohort},${plan},${base},${base * price},${churned}`);
    }
  }
}

const target = join(outDir, "cohorts-72k.csv");
writeFileSync(target, `${rows.join("\n")}\n`, "utf8");
console.log(JSON.stringify({ file: target, rows: rows.length - 1 }));
