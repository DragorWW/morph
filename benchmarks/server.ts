import { app } from "./table.ts";
Deno.serve({
  hostname: "127.0.0.1",
  port: 0,
  onListen({ port }) {
    console.error("PORT", port);
  },
}, (req) => {
  if (req.url.endsWith("/_memory")) return Response.json(Deno.memoryUsage());
  return app.fetch(req);
});
