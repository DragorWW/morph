import { assertEquals, assertThrows } from "@std/assert";
import { compileRows, html, render, styled } from "@vseplet/morph";

const props = {
  request: new Request("http://localhost"),
  route: "/",
  params: {},
  headers: {},
  query: {},
  hx: () => "",
};
const style = styled`padding:2px`;
const values = [
  null,
  undefined,
  false,
  true,
  0,
  -0,
  NaN,
  Infinity,
  "",
  "a",
  "<b>",
];
type Item = typeof values[number];
const rows = compileRows<Item>`<i class="${style}">${(x) => x}</i>`;
const ordinary = (items: Item[]) =>
  items.map((x) => html`<i class="${style}">${x}</i>`);

async function trace(input: unknown, nested: boolean) {
  let turn = 0;
  const advance = () => {
    if (++turn < 64) queueMicrotask(advance);
  };
  queueMicrotask(advance);
  let observed = -1;
  const result = await render(
    nested
      ? html`${input}${() => {
        observed = turn;
        return "tail";
      }}`
      : input,
    props,
  );
  return { result, observed, turn };
}

Deno.test("compiled lists preserve output and completion boundaries", async () => {
  for (const n of [0, 1, 2, 7, values.length]) {
    const items = values.slice(0, n);
    for (const nested of [true, false]) {
      assertEquals(
        await trace(rows(items), nested),
        await trace(ordinary(items), nested),
      );
    }
  }
});

Deno.test("plans capture styles but do not cache row values or returned metadata", async () => {
  const s = { ...style };
  const plan = compileRows<{ id: number }>`${s}:${(x) => x.id}`;
  s.name = "changed";
  const record = { id: 1 };
  const first = plan([record]);
  record.id = 2;
  const a = await render(first, props);
  a.meta.title = "changed";
  assertEquals((await render(first, props)).meta, {});
  assertEquals(a.html, style.name + ":1");
  assertEquals((await render(plan([record]), props)).html, style.name + ":2");
});

Deno.test("unsupported dynamic values fail explicitly", () => {
  const invalid = compileRows<number>`${() => ({} as never)}`;
  assertThrows(() => invalid([1]), TypeError);
  assertThrows(() => compileRows`${{} as never}`, TypeError);
});
