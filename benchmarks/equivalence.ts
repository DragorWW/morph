// deno run --allow-read benchmarks/equivalence.ts file:///path/to/baseline/source/mod.ts
// Only compare trusted local revisions. No HTTP, real clock or random styles.
import * as current from "@vseplet/morph";
const { html, render } = current;

const previous = Deno.args[0];
if (!previous?.startsWith("file:")) {
  throw Error("Pass the baseline module as a file: URL");
}
const original = await import(previous);
function surface(module: Record<string, unknown>) {
  return Object.keys(module).sort().map((key) => {
    const value = module[key];
    return [
      key,
      typeof value,
      typeof value === "function" ? value.length : null,
    ];
  });
}
if (JSON.stringify(surface(current)) !== JSON.stringify(surface(original))) {
  throw Error("Runtime export surface differs from the original module");
}
console.log("Matching runtime exports:", surface(current).length);
const baseline: typeof render = original.render;
const variants = [
  "css",
  "js",
  "meta",
  "mixed",
  "throw",
  "plain",
  "nested",
  "callback",
  "async",
  "false",
  "null",
] as const;
type Variant = typeof variants[number];

async function probe(
  run: typeof render,
  left: Variant,
  right: Variant,
  mode: "single" | "siblings" | "children",
) {
  const events: string[] = [];
  let tick = 0;
  const advance = () => {
    if (++tick < 64) queueMicrotask(advance);
  };
  queueMicrotask(advance);
  function input(kind: Variant, id: string): unknown {
    const log = (s: string) => events.push(id + " " + s + " " + tick);
    const leaf = {
      get isMeta() {
        log("meta");
        return kind === "meta" || kind === "mixed";
      },
      get meta() {
        log("data");
        return { title: id };
      },
      get isCSS() {
        log("css");
        if (kind === "throw") throw Error("read " + id);
        return kind === "css" || kind === "mixed";
      },
      get isJS() {
        log("js");
        return kind === "js";
      },
      get str() {
        log("str");
        queueMicrotask(() => log("queued"));
        return id;
      },
      get name() {
        log("name");
        return "style" + id;
      },
    };
    switch (kind) {
      case "plain":
        return 23;
      case "null":
        return null;
      case "false":
        return false;
      case "nested":
        return html`<b>${input("css", id)}</b>`;
      case "callback":
        return () => {
          log("call");
          return input("js", id);
        };
      case "async":
        return async () => {
          log("start");
          await Promise.resolve();
          log("finish");
          return input("meta", id);
        };
      default:
        return leaf;
    }
  }
  const a = input(left, "A"), b = input(right, "B");
  const rows = [html`${a}`, html`${b}`];
  const template = mode === "single" ? html`${a}|${b}`
    : mode === "siblings" ? rows : html`${rows}`;
  let result;
  try {
    result = await run(template, {
      request: new Request("http://localhost"),
      route: "/",
      params: {},
      headers: {},
      query: {},
      hx: () => "",
    });
  } catch (error) {
    result = String(error);
  }
  events.push("settle " + tick);
  // A sibling may still run after the first rejection.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return JSON.stringify({ result, events });
}
let checked = 0;
for (const a of variants) {
  for (const b of variants) {
    for (const mode of ["single", "siblings", "children"] as const) {
      const expected = await probe(baseline, a, b, mode);
      const actual = await probe(render, a, b, mode);
      if (actual !== expected) {
        throw Error(JSON.stringify({ a, b, mode, expected, actual }));
      }
      checked++;
    }
  }
}
console.log("Matching response and event traces:", checked);
