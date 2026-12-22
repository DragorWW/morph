// deno run benchmarks/render.ts
import { app, draw } from "./table.ts";
for (
  const [path, n, parallel, batches] of [["/", 30, 1, 100], [
    draw,
    30,
    8,
    20,
  ], ["/", 300, 1, 15]] as const
) {
  const url = "http://localhost" + path + "?n=" + n;
  const request = async () => {
    const r = await app.fetch(new Request(url));
    if (r.status !== 200) throw new Error(String(r.status));
    return r.text();
  };
  const expected = await request();
  if (expected.split("<tr>").length !== n + 1) throw new Error("Missing rows");
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(expected),
  );
  const sha256 = Array.from(
    new Uint8Array(digest),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  const samples = [];
  for (let trial = -2; trial < 9; trial++) {
    const start = performance.now();
    for (let i = 0; i < batches; i++) {
      const bodies = await Promise.all(
        Array.from({ length: parallel }, request),
      );
      if (bodies.some((b) => b !== expected)) {
        throw new Error("Unstable response");
      }
    }
    if (trial >= 0) {
      samples.push((performance.now() - start) / (parallel * batches));
    }
  }
  samples.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      path,
      n,
      parallel,
      sha256,
      msPerResponse: samples[4],
      samples,
    }),
  );
}
