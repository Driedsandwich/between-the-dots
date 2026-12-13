# Between the Dots

## About

Between the Dots tests a yes-or-no question about a temperature log at one time. Under a maximum rate of change you choose, it gives the answer when the readings determine it or shows two curves that fit every reading and give opposite answers.

## Try it

Open [Between the Dots on GitHub Pages](https://driedsandwich.github.io/between-the-dots/) once published, or open [index.html](index.html) directly from the downloaded folder. The static demo uses system fonts and runs locally in the browser without a build step or tracking.

The panel between the charts shows the noon question, verdict, and range under the assumed maximum rate. Select **Show two possibilities** to see how two 18 °C readings at 11:40 and 12:20 can allow 23 °C or 13 °C at noon. The curves land on opposite sides of the 20 °C threshold. Choose **Show only readings** to hide them again. Open **Readings in the log** for the table.

Open **Add a reading** and choose **Save reading** to add the prefilled 11:55 reading and change the verdict to **Yes, determined**. **Reset example** restores the original log, question, rate, and chart view. [v2 page changes](CHANGES_v2.md)

For GitHub Pages, publish the repository root as the source folder. Keep `.nojekyll` alongside `index.html` so Pages serves the static files as supplied. [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

## How it works

Each dot represents a reading. The upper chart joins those dots with straight lines. The lower chart uses the nearest readings and the fastest change you allow to find the temperatures that fit at the chosen time. When both answers fit, the tool can display a curve for each answer. An exact reading at the chosen time supplies the recorded answer directly.

## How testing shaped it

| Metric | v1 | v2 |
| --- | ---: | ---: |
| Confident answers despite ambiguity, out of all questions | 1403/12288 (11.42%) | 0/12288 (0.00%) |
| False measured claims, out of all measured claims | 3053/11432 (26.71%) | 0/8379 (0.00%) |
| Witness pairs returned, out of ambiguous questions | — | 1973/1973 (100.00%) |
| Valid witness curves, out of returned curves | — | 3946/3946 (100.00%) |
| Valid witness pairs, out of returned pairs | — | 1973/1973 (100.00%) |

- v2 checks the possible range before giving a definite answer.
- v2 labels a value measured only when there is a reading at that exact time.
- v2 returns a pair of curves when both answers fit.
- v2 checks the slopes into and out of the question time and moves a rounded value inward if needed.
- The benchmark checks that the two curves in each pair give opposite answers to the same question.

These are automated tests run by the builder, not user studies. [Testing log](TESTING.md) · [Benchmark methods](bench/RESULTS.md)

## For AI agents

- Read the input units, meanings of results, and an example request. [llms.txt](llms.txt)
- Check tool arguments and results against the published schemas. [API JSON Schema](api/gap_ink.json)
- Run `node mcp/server.mjs` to start the local stdio server. [MCP folder](mcp/)

## Prior work

- Datawrapper shows gaps as blanks or dashed estimates. Between the Dots can generate two curves that give opposite answers. [Datawrapper, missing data in line charts](https://www.datawrapper.de/docs/missing-data-in-line-charts)
- This FU Berlin thesis (2019) explores animation and dashed lines to make missing data visible. Between the Dots uses a rate limit to check a claim inside a gap. [Animated Transitions to Support Visualization of Missing Data](https://www.mi.fu-berlin.de/en/inf/groups/hcc/theses/finished/2019-Theses/animated-transitions-to-support-visualization-of-missing-data/index.html)
- imputeTS, an R package, fills missing time-series values and plots the results. Between the Dots checks whether two answers to a threshold question can both fit. [imputeTS](https://www.stat.ethz.ch/CRAN/web/packages/imputeTS/refman/imputeTS.html)
- This 2022 study compares ways to show imputed outcomes for scatterplot trends and averages. Between the Dots checks a threshold at one time under a stated maximum rate of change. [Evaluating the Use of Uncertainty Visualisations for Imputations](https://mucollective.northwestern.edu/files/2022-uncertainty-vis-for-imputations.pdf)

## Credits

Built by a solo student entrant. AI coding agents (OpenAI Codex) wrote the code and screen mock-ups under the entrant's direction. Claude Code (Anthropic) coordinated the agents, re-ran and reviewed the tests and screenshots, and recorded the demo video.

The site uses browser APIs. The tooling uses Node.js built-ins (MIT, with separate terms for bundled components). Independent schema validation used Python `jsonschema` (MIT). [Node.js licence](https://github.com/nodejs/node/blob/main/LICENSE) · [Project notes](NOTES.md)

## License

MIT. Copyright (c) 2026 Driedsandwich. [Full licence](LICENSE)
