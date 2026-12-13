import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createRecord, witnessPair } from "../core/gap-ink.mjs";

const tool = JSON.parse(readFileSync(new URL("../api/gap_ink.json", import.meta.url), "utf8"));
const server = fileURLToPath(new URL("../mcp/server.mjs", import.meta.url));
const sample = {
  observations: [{ time: 700, value: 18 }, { time: 740, value: 18 }],
  maxRate: 0.25, time: 720, threshold: 20,
};

function request(id, method, params) {
  return { jsonrpc: "2.0", id, method, params };
}

function exchange(messages) {
  const directory = mkdtempSync(join(tmpdir(), "between-the-dots-mcp-"));
  const input = join(directory, "stdin");
  const output = join(directory, "stdout");
  const errors = join(directory, "stderr");
  const stdio = [];
  try {
    // Use file descriptors so local sandboxes can run the same stdio protocol checks.
    writeFileSync(input, messages.map(message => JSON.stringify(message)).join("\n") + "\n");
    stdio.push(openSync(input, "r"));
    stdio.push(openSync(output, "w"));
    stdio.push(openSync(errors, "w"));
    const child = spawnSync(process.execPath, [server], { stdio, timeout: 5000 });
    const stderr = readFileSync(errors, "utf8");
    assert.ifError(child.error);
    assert.equal(child.status, 0, stderr);
    assert.equal(stderr, "");
    return readFileSync(output, "utf8").trim().split("\n").map(line => JSON.parse(line));
  } finally {
    for (const fd of stdio) closeSync(fd);
    rmSync(directory, { recursive: true, force: true });
  }
}

test("modern MCP discovery, tool listing and both answer branches share the core", () => {
  const metadata = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientCapabilities": {},
  };
  const requestModern = (id, method, params = {}) => request(id, method, { ...params, _meta: metadata });
  const results = exchange([
    requestModern(1, "server/discover"),
    requestModern(2, "tools/list"),
    requestModern(3, "tools/call", { name: tool.name, arguments: sample }),
    requestModern(4, "tools/call", { name: tool.name, arguments: { ...sample, threshold: 24 } }),
    requestModern(5, "tools/call", { name: tool.name, arguments: { ...sample, maxRate: -1 } }),
    requestModern(6, "tools/call", { name: "unknown" }),
    request(7, "tools/list"),
  ]);
  assert.deepEqual(results.map(item => item.id), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(results[0].result.supportedVersions.includes("2026-07-28"));
  assert.deepEqual(results[1].result.tools, [tool]);
  const core = witnessPair(createRecord(sample.observations, sample.maxRate), sample);
  assert.equal(results[2].result.resultType, "complete");
  assert.deepEqual(results[2].result.structuredContent, core);
  assert.deepEqual(JSON.parse(results[2].result.content[0].text), core);
  assert.equal(results[3].result.structuredContent.answer, "no");
  assert.equal(results[4].result.isError, true);
  assert.match(results[4].result.content[0].text, /non-negative/);
  assert.equal(results[5].error.code, -32602);
  assert.equal(results[6].error.code, -32602);
});

test("legacy MCP initializes, accepts the ready notification, and lists one tool", () => {
  const results = exchange([
    request(1, "initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } }),
    { jsonrpc: "2.0", method: "notifications/initialized" },
    request(2, "ping"),
    request(3, "tools/list"),
    request(4, "tools/call", { name: tool.name, arguments: sample }),
  ]);
  assert.deepEqual(results.map(item => item.id), [1, 2, 3, 4]);
  assert.equal(results[0].result.protocolVersion, "2025-11-25");
  assert.deepEqual(results[1].result, {});
  assert.deepEqual(results[2].result.tools, [tool]);
  assert.equal(results[3].result.structuredContent.status, "undetermined");
});
