# Between the Dots benchmark

Run the benchmark from the directory containing `index.html`.

```sh
node bench/compare.mjs
```

The command prints both versions' metrics and writes [RESULTS_v1_v2.json](RESULTS_v1_v2.json).

| Metric | v1 | v2 |
| --- | ---: | ---: |
| Confident answers despite ambiguity, out of all questions | 1403/12288 (11.42%) | 0/12288 (0.00%) |
| False measured claims, out of all measured claims | 3053/11432 (26.71%) | 0/8379 (0.00%) |
| Witness pairs returned, out of ambiguous questions | — | 1973/1973 (100.00%) |
| Valid witness curves, out of returned curves | — | 3946/3946 (100.00%) |
| Valid witness pairs, out of returned pairs | — | 1973/1973 (100.00%) |

Seed `6986519` generated `192 (64 per scenario)` logs and `12288 (64 per log)` questions. The reference counted `1973` ambiguous questions. v1 left `856` queries outside its line unanswered. v1 returns no witness curves by design.

The scenarios use a one-minute grid with consecutive missing runs, missing start and end observations, or every scheduled observation retained. The generator queries all scheduled minutes and adds seeded integer or half-minute queries. A half-minute can be unmeasured even in the complete-grid scenario. Thresholds vary around the nearest reading. The reference intersects reach intervals from every observation. Curve validation checks exact observation values, increasing knot times, each segment's absolute slope, and opposite answers at the query knot.

| Scenario | v1 confident despite ambiguity | v1 false measured claims |
| --- | ---: | ---: |
| Consecutive gaps | 1355/4096 (33.08%) | 2195/4096 (53.59%) |
| Edge gaps | 25/4096 (0.61%) | 402/3240 (12.41%) |
| No gaps | 23/4096 (0.56%) | 456/4096 (11.13%) |
