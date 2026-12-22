// Deno + V8 CPU samples. Write to stdout and keep the raw profile outside git.
import { Session } from "node:inspector";
import { app } from "./table.ts";

const request = async () => {
  const response = await app.fetch(new Request("http://localhost/?n=300"));
  if (!response.ok) throw Error(response.statusText);
  return response.text();
};
const expected = await request();
if (expected.split("<tr>").length !== 301) throw Error("missing rows");
const run = async (count) => {
  for (let i = 0; i < count; i++) {
    if (await request() !== expected) throw Error("unstable output");
  }
};
await run(250);
const session = new Session();
session.connect();
function post(method, args = {}) {
  return new Promise((resolve, reject) =>
    session.post(
      method,
      args,
      (error, data) => error ? reject(error) : resolve(data),
    )
  );
}
try {
  await post("Profiler.enable");
  await post("Profiler.setSamplingInterval", { interval: 200 });
  await post("Profiler.start");
  await run(4000);
  const { profile } = await post("Profiler.stop");
  console.log(JSON.stringify(profile));
} finally {
  session.disconnect();
}
