import { assertEquals } from "@std/assert";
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
