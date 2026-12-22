# Process table measurements

Run from the Morph root with Deno and Node installed. Run `deno test` once
to populate the dependency cache. No benchmark launches ps or reads live
processes. Every revision must use the same 30- and 300-row inputs.

- `deno run --cached-only benchmarks/render.ts` measures in-process app.fetch
  including response body consumption. Parallel batches report amortized
  time per response, not request latency.
- `node benchmarks/http.mjs 2 8` starts a loopback Deno server on an ephemeral
  port and drives eight persistent connections from Node. Each case warms
  for 500 ms. The two seconds exclude warmup. Latency ends at body read.
  Completion rate includes comparing every body. The client uses closed-loop
  load, so requests wait for the previous response on their connection.
- `node benchmarks/compare.mjs DIR_A DIR_B DIR_C > results.json` rotates each
  directory through all positions. It checks signatures and ranks the
  highest median throughput with p99 no higher than the first directory.
  The directories must contain the same benchmark protocol. For historical
  Morph revisions without this harness, stage their source and deno.json
  alongside the harness from commit 1098197 (ordinary html).
- `deno run --allow-read benchmarks/equivalence.ts file:///path/to/old/source/mod.ts`
  compares ordinary rendering with a trusted reference. Compiled lists have
  separate differential tests in tests/components/rows.test.ts.

The HTTP report samples RSS and heap before and after each window. These
are not peaks. V8 trace pauses are approximate, since log delivery can lag
the window and tracing itself has overhead. Measurements include local
networking but exclude external services, TLS and browser rendering.

## When to specialize

Use `compileRows<T>` for homogeneous dense lists with fixed CSS and pure,
synchronous scalar selectors. The tag snapshots CSS at plan creation. The
returned function reads the items immediately and creates a single renderable
value. Insert it into html just like an array of rows. Data and CSS are raw,
with the same escaping responsibilities as html. Selectors that throw do
so at list construction. Keep ordinary html for dynamic styles, asynchronous
work, observable getters, or code that needs the individual templates.
