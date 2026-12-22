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
  compares ordinary rendering with a trusted reference. The same probe checks runtime export names, kinds and arities.

The HTTP report samples RSS and heap before and after each window. These
are not peaks. V8 trace pauses are approximate, since log delivery can lag
the window and tracing itself has overhead. Measurements include local
networking but exclude external services, TLS and browser rendering.

Use `node benchmarks/http.mjs 2 8 --transport-only` as a diagnostic control.
It serves precomputed response bytes from the benchmark process only.
Check each body hash against ordinary rendering. Never rank replay against
renderers or report it as Morph performance. The control still includes
response construction, HTTP, client-side buffering and validation.

### V8 and scheduling probes

Use the same profile.mjs harness in the original and candidate source
snapshots. From the original Morph tree run
`deno run --cached-only --allow-sys=inspector benchmarks/profile.mjs > render.cpuprofile`.
It samples 4,000 warmed app.fetch responses with 300 rows. Keep this
separate from HTTP timing. Pass the profile and both source paths to
Relay's experiments/contracts-temporal.mjs as described in its analysis
README. Then run the generated probe from the candidate Morph tree.

```sh
deno run --cached-only --allow-read="$REPORT" benchmarks/replay.mjs "$REPORT"
```

REPORT is the absolute path to the scheduling JSON. Replay checks a
nonthrowing getter that schedules a delayed write. It supplements the
broader equivalence.ts traces. Neither tool is required to use Morph.
