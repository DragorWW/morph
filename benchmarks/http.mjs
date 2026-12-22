import { Buffer } from "node:buffer";
import process from "node:process";
// node benchmarks/http.mjs [seconds per case] [concurrency]
// Deno owns the server, Node drives independent keep-alive connections.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { Agent, get } from "node:http";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
const seconds = Number(process.argv[2] ?? 3),
  concurrency = Number(process.argv[3] ?? 8);
if (!(seconds > 0 && Number.isInteger(concurrency) && concurrency > 0)) {
  throw Error("Invalid load");
}
const transportOnly = process.argv[4] === "--transport-only";
const child = spawn("deno", [
  "run",
  "--cached-only",
  "--allow-net=127.0.0.1",
  "--v8-flags=--trace-gc-nvp",
  fileURLToPath(new URL("./server.ts", import.meta.url)),
  ...(transportOnly ? ["--transport-only"] : []),
], { stdio: ["ignore", "pipe", "pipe"] });
const agent = new Agent({ keepAlive: true, maxSockets: concurrency });
let gc = 0, pause = 0;
function trace(line) {
  const m = line.match(/\bpause=([\d.]+)/);
  if (m) {
    gc++;
    pause += Number(m[1]);
    return true;
  }
}
createInterface({ input: child.stdout }).on("line", trace);
try {
  const port = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", () => reject(Error("Server exited before listen")));
    createInterface({ input: child.stderr }).on("line", (line) => {
      if (line.startsWith("PORT ")) resolve(Number(line.slice(5)));
      else if (!trace(line)) console.error(line);
    });
  });
  const read = (path) => {
    return new Promise((resolve, reject) => {
      const req = get({ hostname: "127.0.0.1", port, path, agent }, (res) => {
        const parts = [];
        res.on("data", (p) => parts.push(p)).on("error", reject).on(
          "end",
          () => {
            if (res.statusCode !== 200) {
              return reject(Error("HTTP " + res.statusCode));
            }
            resolve(Buffer.concat(parts));
          },
        );
      });
      req.on("error", reject).setTimeout(
        10000,
        () => req.destroy(Error("Timeout")),
      );
    });
  };
  for (const path of ["/?n=30", "/draw/cmp-0?n=30", "/?n=300"]) {
    const body = await read(path);
    const sha256 = createHash("sha256").update(body).digest("hex");
    const run = async (ms) => {
      const latencies = [];
      const start = performance.now();
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (performance.now() - start < ms) {
          const t = performance.now();
          const response = await read(path);
          latencies.push(performance.now() - t);
          if (!body.equals(response)) throw Error("Response changed");
        }
      }));
      return { elapsed: performance.now() - start, latencies };
    };
    await run(500);
    const before = JSON.parse(await read("/_memory"));
    gc = pause = 0;
    const { elapsed, latencies: l } = await run(seconds * 1000);
    const after = JSON.parse(await read("/_memory"));
    l.sort((a, b) => a - b);
    const pct = (p) => l[Math.ceil(l.length * p) - 1];
    console.log(
      JSON.stringify({
        path,
        concurrency,
        transportOnly,
        sha256,
        bytes: body.length,
        count: l.length,
        elapsed,
        rps: l.length * 1000 / elapsed,
        p50: pct(.5),
        p95: pct(.95),
        p99: pct(.99),
        gc,
        pause,
        before,
        after,
      }),
    );
  }
} finally {
  agent.destroy();
  if (child.exitCode === null && child.pid) {
    const closed = once(child, "exit");
    child.kill();
    await closed;
  }
}
