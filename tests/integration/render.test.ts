import { assertEquals, assertRejects } from "@std/assert";
import { html, js, meta, styled } from "@vseplet/morph";
import { renderWithEmptyRequest } from "$/tests/helpers";

Deno.test("render merges siblings in source order even when the first finishes last", async () => {
  const a = styled`color:red`, b = styled`color:blue`;
  const first = html`${async () => {
    await Promise.resolve();
    return "A";
  }}${a}${js`a();`}${meta({ title: "first" })}`;
  const last = html`B${b}${js`b();`}${meta({ title: "last" })}`;
  for (const input of [[first, last], html`${[first, last]}`]) {
    const result = await renderWithEmptyRequest(() => input);
    assertEquals(result.html, "A" + a.name + "B" + b.name);
    assertEquals(result.css, a.str + b.str);
    assertEquals(result.js, js`a();`.str + js`b();`.str);
    assertEquals(result.meta.title, "last");
  }
});

Deno.test("render keeps scalar interpolation semantics and late argument reads", async () => {
  const template = html`${0}|${false}|${null}|${undefined}|${true}|${"old"}`;
  const result = renderWithEmptyRequest(() => template);
  queueMicrotask(() => template.args[5] = "new");
  assertEquals((await result).html, "0||||true|new");
});

Deno.test("render stops reading interpolations after a rejection", async () => {
  let ran = false;
  const template = html`${1}${() => Promise.reject(new Error("stop"))}${() =>
    ran = true}`;
  await assertRejects(
    () => renderWithEmptyRequest(() => template),
    Error,
    "stop",
  );
  assertEquals(ran, false);
});

Deno.test("scalar rendering yields before reading the next argument", async () => {
  const template = html`${1}${"old"}`;
  const result = renderWithEmptyRequest(() => template);
  queueMicrotask(() => queueMicrotask(() => template.args[1] = "new"));
  assertEquals((await result).html, "1new");
});
