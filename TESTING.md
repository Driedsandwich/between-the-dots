# Iteration log

These results come from automated tests run by the builder, not user studies.

1. **v1.** The straight line supplied a yes or no at every time it covered, and v1 marked those times as measured.
2. **Test.** Ran `node bench/compare.mjs --v1-only` from this directory against seeded generated logs with consecutive gaps, edge gaps, and no missing grid readings. A separate reference checked whether both answers could fit the observations and rate. The run printed `Seed: 6986519`, `Logs: 192 (64 per scenario)`, `Questions: 12288 (64 per log)`, and `Ambiguous questions (reference): 1973`.
3. **What the baseline showed.** The run printed `v1 confident despite ambiguity: 1403/12288 (11.42%)` and `v1 false measured claims: 3053/11432 (26.71%)`. The consecutive gap scenario contributed `1355/4096 (33.08%)` confidently answered ambiguous questions. This led to making the long gap the focus of the example and making the straight joins easy to compare with the readings and the two possible curves.
4. **v2.** Measurement labels now come from exact timestamp matches. The nearest observations and rate constrain the feasible range, using just the nearest end observation outside the record. v2 returns two rate-limited curves when one can be above and one can be at or below the threshold.
5. **Decimal follow-up.** A builder-run probe with fractional times and rates first printed `{"count":2000,"invalid":65,"failed":0}`. Some extrema rounded outward and failed the slope check. v2 now checks each new segment's slope and moves a rounded knot inward when needed. The same probe printed `{"count":2000,"invalid":0,"failed":0}`. `test/core.test.mjs` keeps a case from that probe.
6. **v2 retest.** Ran `node bench/compare.mjs` on the same seeded questions. It printed `v2 confident despite ambiguity: 0/12288 (0.00%)`, `v2 false measured claims: 0/8379 (0.00%)`, `v2 witness pairs returned: 1973/1973 (100.00%)`, `v2 valid witness curves: 3946/3946 (100.00%)`, and `v2 valid witness pairs: 1973/1973 (100.00%)`.

[Benchmark methods and results](bench/RESULTS.md)

## Screenshot review follow-up

| Run | Tests reported | Passed | Failed | Cancelled | Skipped | Todo |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `node --test` | 3 test files | 3 | 0 | 0 | 0 | 0 |
| `NODE_OPTIONS=--test-isolation=none node --test` | 21 individual tests | 21 | 0 | 0 | 0 | 0 |

Run either command from the site folder. Node v26.13.0 in the sandbox summarized the default run by file. The second run reports each case across the nine core, ten page, and two MCP tests. Both MCP tests run the existing server as a child process and check its newline-delimited stdio using temporary files. [Page tests](test/demo.test.mjs) · [MCP tests](test/mcp.test.mjs)

- The page tests use a DOM stub. They cover document order, the primary reveal action, the near-level readings and both curves, the rate assumption, direct SVG labels, and the data-URL icon. They also cover the phone scroll trigger, the embedded core bytes, adding and rejecting readings, and Reset.
- Calculated contrast for 12 text and eight graphics or control palette pairs used by the page. The lowest ratios were 6.28:1 for text and 3.08:1 for graphics and controls. Full WCAG 2.2 AA conformance remains unverified. [WCAG 2.2 contrast minimum](https://www.w3.org/TR/WCAG22/#contrast-minimum) · [WCAG 2.2 non-text contrast](https://www.w3.org/TR/WCAG22/#non-text-contrast)
- Chromium was installed, but startup in the sandbox failed with “shutdown: Operation not permitted (1).” No browser tests ran. Live checks for keyboard and reduced-motion behavior, horizontal overflow at 360 px, favicon requests, and loading through `file://` and an HTTP subfolder remain unverified. [v2 change checklist](CHANGES_v2.md)

## Re-check on the builder's Mac (Claude Code, 2026-12-13)

The coding agents' sandbox could not start Chromium, so Claude Code re-ran the checks on the builder's Mac.

`node --test` (with a headless Chromium available): 21 tests, 21 passed, 0 failed, 0 skipped. These are core, DOM-stub page and MCP tests; they do not drive a real browser. Pages were served locally and also opened directly from the files (file://). At 1440 px and 360 px wide, Chromium reported no console errors and no horizontal overflow, and the main button worked in both widths. The button checked was **Show two possibilities**. Keyboard, screen-reader and reduced-motion checks have not been run.
