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

Deno.test("read leaf fields once before yielding, including callback results", async () => {
  let style = "before";
  const reads: string[] = [];
  const cell = {
    get isMeta() {
      reads.push("meta");
      return false;
    },
    get isCSS() {
      reads.push("css");
      return true;
    },
    get name() {
      reads.push("name");
      return "cell";
    },
    get str() {
      reads.push("str");
      queueMicrotask(() => style = "after");
      return style;
    },
  };
  const out = await render(html`${cell}${() => cell}`, props);
  assertEquals(out.html, "cellcell");
  assertEquals(out.css, "beforeafter");
  assertEquals(reads, [
    "meta",
    "css",
    "name",
    "str",
    "meta",
    "css",
    "name",
    "str",
  ]);
});

Deno.test("throwing leaf accessor rejects before the next interpolation", async () => {
  let ran = false;
  const bad = {
    get isCSS() {
      throw new Error("css read");
    },
  };
  await assertRejects(
    () => render(html`${bad}${() => ran = true}`, props),
    Error,
    "css read",
  );
  assertEquals(ran, false);
});

Deno.test("rejection crosses pending template parts before reaching the caller", async () => {
  const events: string[] = [];
  const bad = {
    get isCSS() {
      throw new Error("read");
    },
  };
  const failed = render(html`${styled`a`}${bad}`, props).catch(() =>
    events.push("reject")
  );
  // The original reducer forwards errors through the unused trailing part.
  let marker = Promise.resolve();
  for (let i = 0; i < 5; i++) marker = marker.then(() => {});
  await Promise.all([failed, marker.then(() => events.push("marker"))]);
  assertEquals(events, ["marker", "reject"]);
});

Deno.test("render captures mutable parts synchronously but reads arguments later", async () => {
  const parts = ["<", ">"];
  const template = { str: parts, args: ["old"] };
  const pending = render(template, props);
  parts[1] = "!";
  template.args[0] = "new";
  assertEquals((await pending).html, "<new>");
});

Deno.test("render skips absent parts in hand-built templates", async () => {
  const parts = ["<", , ">"];
  const result = await render({ str: parts, args: ["x", "ignored"] }, props);
  assertEquals(result.html, "<x>");
});

Deno.test("sibling getters may schedule a change between consecutive row reads", async () => {
  const first = html`${1}${"before"}`;
  const style = {
    get isCSS() {
      queueMicrotask(() => queueMicrotask(() => {
        second.args[1] = "after";
      }));
      return true;
    },
    name: "",
    str: "",
  };
  const second = html`${style}${"before"}`;
  const result = await render(html`${[first, second]}`, props);
  assertEquals(result.html, "1beforeafter");
});

Deno.test("frozen hand-built parts with raw can still have holes or accessors", async () => {
  let suffix = ">";
  const parts = Object.assign(["<", , ">"], { raw: [] });
  Object.defineProperty(parts, 2, { get: () => suffix });
  const result = render({ str: Object.freeze(parts), args: ["x", "ignored"] }, props);
  suffix = "!";
  assertEquals((await result).html, "<x>");
});
