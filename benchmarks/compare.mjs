import process from "node:process";
// node benchmarks/compare.mjs BASE_DIR CANDIDATE_DIR [...]
// Each directory supplies the same render and HTTP cases. Use separate
// processes so module state, GC and JIT feedback cannot cross variants.
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
const roots = process.argv.slice(2).map((dir) => resolve(dir));
if (roots.length < 2) throw Error("Supply baseline and candidate directories");
const data = roots.map(() => []);
function run(cwd, command, args) {
  return execFileSync(command, args, { cwd, encoding: "utf8", timeout: 60000 })
    .trim().split("\n").map((line) => JSON.parse(line));
}
for (let round = 0; round < roots.length; round++) {
  for (let offset = 0; offset < roots.length; offset++) {
    const i = (round + offset) % roots.length, dir = roots[i];
    const render = run(dir, "deno", [
      "run",
      "--cached-only",
      "benchmarks/render.ts",
    ]);
    const http = run(dir, process.execPath, ["benchmarks/http.mjs", "2", "8"]);
    const signature = JSON.stringify([
      render.map((r) => [r.path, r.n, r.parallel, r.sha256]),
      http.map((r) => [r.path, r.concurrency, r.sha256]),
    ]);
    if (
      !render.length || !http.length ||
      (data[0].length && signature !== data[0][0].signature)
    ) throw Error("Different workload or response: " + dir);
    data[i].push({ signature, render, http });
    console.error("measured", round + 1, dir);
  }
}
function median(values) {
  const n = values.length;
  values.sort((a, b) => a - b);
  return (values[Math.floor(n / 2)] + values[Math.floor((n - 1) / 2)]) / 2;
}
const results = roots.map((dir, i) =>
  data[i][0].http.map(({ path }, j) => {
    const stat = (f) => median(data[i].map((r) => f(r.http[j])));
    return {
      dir,
      path,
      us: median(data[i].map((r) => 1000 * r.render[j].msPerResponse)),
      rps: stat((x) => x.rps),
      p50: stat((x) => x.p50),
      p95: stat((x) => x.p95),
      p99: stat((x) => x.p99),
      rssMiB: stat((x) => x.after.rss / 1048576),
      gcMsPer1000: stat((x) => 1000 * x.pause / x.count),
    };
  })
);
const ranking = results[0].map((base, j) =>
  results.map((rows) => rows[j]).filter((r) => r.p99 <= base.p99).sort((a, b) =>
    b.rps - a.rps
  )[0]
);
console.log(JSON.stringify({ results, ranking, data }));
