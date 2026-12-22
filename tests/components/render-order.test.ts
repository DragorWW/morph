import { assertEquals, assertRejects } from "@std/assert";
import { html, js, meta, render, styled } from "@vseplet/morph";

const props = {
  request: new Request("http://localhost"),
  route: "/",
  params: {},
  headers: {},
  query: {},
  hx: () => "",
};

Deno.test("render reads arguments in order across microtasks", async () => {
  const calls: string[] = [];
  const template = html`${1}${() => calls.join(",")}`;
  const result = render(template, props);
  calls.push("sync");
  queueMicrotask(() => calls.push("queued"));
  assertEquals((await result).html, "1sync,queued");
});

Deno.test("render aborts before later interpolations on rejection", async () => {
  let ran = false;
  await assertRejects(
    () =>
      render(
        html`${() => Promise.reject(new Error("stop"))}${() => ran = true}`,
        props,
      ),
    Error,
    "stop",
  );
  assertEquals(ran, false);
});

Deno.test("child arrays merge in source order even when the last child finishes first", async () => {
  const a = styled`color:red`, b = styled`color:blue`;
  const first = html`${async () => {
    await Promise.resolve();
    return "A";
  }}${a}${js`a();`}${meta({ title: "first" })}`;
  const last = html`B${b}${js`b();`}${meta({ title: "last" })}`;
  for (const input of [[first, last], html`${[first, last]}`]) {
    const result = await render(input, props);
    assertEquals(result.html, "A" + a.name + "B" + b.name);
    assertEquals(result.css, a.str + b.str);
    assertEquals(result.js, js`a();`.str + js`b();`.str);
    assertEquals(result.meta.title, "last");
  }
});
