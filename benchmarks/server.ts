import { app } from "./table.ts";
// Diagnostic control only. Keep the same bytes and headers, excluding
// routing, rendering and encoding from the timed requests.
const replay = new Map<
  string,
  { bytes: Uint8Array; headers: Headers }
>();
if (Deno.args.includes("--transport-only")) {
  for (const path of ["/?n=30", "/draw/cmp-0?n=30", "/?n=300"]) {
    const res = await app.fetch(new Request("http://localhost" + path));
    if (!res.ok) throw Error(path);
    replay.set(path, {
      bytes: new Uint8Array(await res.arrayBuffer()),
      headers: res.headers,
    });
  }
}
Deno.serve({
  hostname: "127.0.0.1",
  port: 0,
  onListen({ port }) {
    console.error("PORT", port);
  },
}, (req) => {
  if (req.url.endsWith("/_memory")) return Response.json(Deno.memoryUsage());
  if (replay.size) {
    const row = replay.get(req.url.slice(req.url.indexOf("/", 8)));
    return row
      ? new Response(row.bytes, { headers: row.headers })
      : new Response(null, { status: 404 });
  }
  return app.fetch(req);
});
