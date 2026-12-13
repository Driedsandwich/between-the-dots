# Notes

## Scope and limits

- The browser demo starts with a temperature log, a noon question, and a maximum rate of 0.25 °C per minute. Question and reading times use whole minutes from 08:00 through 16:00. For other logs, time origins, or fractional minutes, use the JavaScript core or MCP tool. The benchmark uses generated logs.
- The model assumes exact observations and a constant maximum absolute rate. Every neighbouring pair of readings must satisfy that limit. Adding the query knot to an otherwise straight join makes a whole witness curve whenever the knot is reachable from its neighbours. Outside the record the nearest end observation supplies the sole constraint and the witness through that query is a feasibility example.
- Time matching and rate calculations use JavaScript numbers. Rounding near saturation or a threshold can affect the comparison. A rate-inconsistent record, numeric overflow, or a witness knot too close to a floating-point boundary can produce an error. The benchmark uses exact quarter-degree steps and integer or half-minute query times.
- Both static hosting and direct file opening load the embedded core through a data URL. When editing the core, copy its full source into the `local-core` script block. A test checks that the copy matches. The browser path assumes JavaScript modules and a policy allowing the inline entry point and a data URL module. [MDN on module loading](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules/Modules_on_the_web)
- The page test exercises the live result, editing controls, and generated SVG against a Node DOM stub. Real browser rendering, keyboard behaviour, direct file opening in a browser, and live GitHub Pages hosting remain unverified.
- MCP was checked by running the stdio subprocess with a test client. The server implements a local tools-only subset with discovery for `2026-07-28` and handshake support for `2025-11-25` and `2025-06-18`. Node tests exercised the first two revisions. Third-party client interoperability and the `2025-06-18` path remain unverified. [MCP versioning](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning) · [MCP stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio) · [MCP legacy lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)
- Independent JSON Schema verification printed `MCP JSON Schema 2020-12: 2 schemas, 4 inputs, 4 outputs validated.` Real student use, learning outcomes, and novelty relative to other tools remain unverified.

## Libraries and assets

- The deliverables use browser APIs and Node.js built-ins. Node.js is the execution environment and is MIT-licensed with bundled components under their own terms. No npm packages or MCP SDK are required. [Node.js licence](https://github.com/nodejs/node/blob/main/LICENSE)
- Python `jsonschema` 4.19.2 (MIT, as reported by the installed package metadata) was used for the separately run schema validation. It is neither bundled nor required.
- Sample data, the SVG chart generated from it, and the supplied code and text were created for this task. There are no reused images, fonts, or other assets.
