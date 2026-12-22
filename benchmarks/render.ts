// deno run benchmarks/render.ts
// Same five columns and refresh route as examples/deno-process-list.
// Keep process discovery, clock and random CSS names out of the comparison.
import { basic, component, html, meta, Morph, styled } from "@vseplet/morph";

const cell = {
  ...styled`padding:4px`,
  name: "cell",
  str: ".cell{padding:4px}",
};
const records = Array.from(
  { length: 300 },
  (_, pid) => ({
    pid,
    user: "demo",
    cpu: "0.1",
    mem: "1.2",
    command: "deno run main.ts",
  }),
);
// Keep the example’s async component dispatch without timing an OS command.
// deno-lint-ignore require-await
const table = component(async ({ query, hx }) => {
  const rows = records.slice(0, Number(query.n));
  return html`<div ${hx()} hx-trigger="every 2s"><table>${
    rows.map((p) =>
      html`<tr><td class="${cell}">${p.pid}</td><td class="${cell}">${p.user}</td><td class="${cell}">${p.cpu}</td><td class="${cell}">${p.mem}</td><td class="${cell}">${p.command}</td></tr>`
    )
  }</table></div>`;
});
const home = component(() =>
  html`${meta({ title: "Process Monitor" })}<h1>Processes</h1>${table}`
);
const app = new Morph({ layout: basic({ htmx: true }) }).page("/", home)
  .partial(table).build();
for (
  const [path, n, parallel, batches] of [["/", 30, 1, 100], [
    "/draw/" + table.name,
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
