// Feed a VM counterexample to the actual renderer, without injecting code.
import { html, render } from "@vseplet/morph";
const report = JSON.parse(await Deno.readTextFile(Deno.args[0]));
const checked = new Set();
for (const { checks } of report.plans) {
  const example = checks.batch?.state;
  if (!example || example.probe.reject) continue;
  const { writer, target, delay } = example.probe;
  if (
    ![writer, target].every((i) => i === 0 || i === 1) ||
    !Number.isInteger(delay) || delay < 1 || delay > 16
  ) throw Error("Unsupported witness");
  const key = JSON.stringify(example.probe);
  if (checked.has(key)) continue;
  const values = [0, 0];
  const events = [];
  function defer(n) {
    queueMicrotask(() => {
      if (n > 1) defer(n - 1);
      else {
        values[target]++;
        events.push(["write", target]);
      }
    });
  }
  const rows = values.map((_, id) => {
    const style = {
      get isCSS() {
        events.push(["read", id, 0]);
        if (writer === id) defer(delay);
        return true;
      },
      name: "",
      str: "",
    };
    const row = html`${style}${0}`;
    Object.defineProperty(row.args, 1, {
      get() {
        events.push(["read", id, values[id]]);
        return values[id];
      },
    });
    return row;
  });
  const result = await render(html`${rows}`, {});
  const project = (trace) =>
    trace.filter((e) => e[1] !== "finish").map((e) => e.slice(1));
  const expected = project(example.before);
  const same = (trace) => JSON.stringify(events) === JSON.stringify(trace);
  if (!same(expected) || same(project(example.after))) {
    throw Error(JSON.stringify({ expected, events }));
  }
  const output = expected.filter((e) => e[0] === "read").slice(2).map((e) =>
    e[2]
  ).join("");
  if (result.html !== output) throw Error("Wrong final output");
  checked.add(key);
  console.log(key, result.html);
}
if (!checked.size) throw Error("No replayable scheduling counterexamples");
