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
export const app = new Morph({ layout: basic({ htmx: true }) }).page("/", home)
  .partial(table).build();
export const draw = "/draw/" + table.name;
