import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { createRecord, witnessPair } from "../core/gap-ink.mjs";

const tool = JSON.parse(readFileSync(new URL("../api/gap_ink.json", import.meta.url), "utf8"));
const modernVersion = "2026-07-28";
const legacyVersions = ["2025-11-25", "2025-06-18"];
const supportedVersions = [modernVersion, ...legacyVersions];
const capabilities = { tools: {} };
const serverInfo = {
  name: "between-the-dots",
  title: "Between the Dots",
  description: "Between the Dots checks what temperature readings can say about a threshold under a maximum rate of change.",
  version: "1.0.0",
};
const namespace = "io.modelcontextprotocol/";
let legacyInitialized = false;

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const hasOnly = (value, keys) => isObject(value)
  && Object.keys(value).length === keys.length
  && keys.every(key => Object.hasOwn(value, key));
const text = value => [{ type: "text", text: value }];

function runTool(args) {
  try {
    if (!hasOnly(args, tool.inputSchema.required)) {
      throw new TypeError("Supply observations, maxRate, time, and threshold.");
    }
    if (!Array.isArray(args.observations)
      || !args.observations.every(point => hasOnly(point, ["time", "value"]))) {
      throw new TypeError("Observations must be an array of time and value objects.");
    }
    const { observations, maxRate, time, threshold } = args;
    const structuredContent = witnessPair(createRecord(observations, maxRate), { time, threshold });
    return { structuredContent, content: text(JSON.stringify(structuredContent)) };
  } catch (error) {
    if (!(error instanceof TypeError || error instanceof RangeError)) throw error;
    return { isError: true, content: text(error.message) };
  }
}

function respond(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function errorResponse(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: { code, message, data } };
}

function handle(message) {
  if (!isObject(message) || message.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return errorResponse(null, -32600, "Invalid request");
  }
  if (!Object.hasOwn(message, "id")) return undefined;

  const { id, method, params } = message;
  if (typeof id !== "string" && !Number.isFinite(id)) {
    return errorResponse(null, -32600, "Invalid request ID");
  }
  if (params !== undefined && !isObject(params)) {
    return errorResponse(id, -32602, "Parameters must be an object");
  }
  if (method === "initialize") {
    if (typeof params?.protocolVersion !== "string" || !isObject(params.capabilities)
      || !isObject(params.clientInfo)) {
      return errorResponse(id, -32602, "Supply protocolVersion, capabilities, and clientInfo");
    }
    const protocolVersion = legacyVersions.includes(params.protocolVersion) ? params.protocolVersion : legacyVersions[0];
    legacyInitialized = true;
    return respond(id, { protocolVersion, capabilities, serverInfo });
  }

  const metadata = params?._meta;
  const requested = metadata?.[namespace + "protocolVersion"];
  const modern = requested !== undefined || !legacyInitialized || method === "server/discover";
  if (modern) {
    if (typeof requested !== "string" || !isObject(metadata?.[namespace + "clientCapabilities"])) {
      return errorResponse(id, -32602, "Supply protocolVersion and clientCapabilities in MCP request metadata");
    }
    if (requested !== modernVersion) {
      return errorResponse(id, -32022, "Unsupported protocol version", { supported: supportedVersions, requested });
    }
  }

  let result;
  switch (method) {
    case "server/discover":
      result = { supportedVersions, capabilities };
      break;
    case "ping":
      result = {};
      break;
    case "tools/list":
      if (params?.cursor !== undefined) return errorResponse(id, -32602, "Invalid cursor");
      result = { tools: [tool] };
      break;
    case "tools/call":
      if (params?.name !== tool.name) return errorResponse(id, -32602, "Unknown tool");
      if (params.arguments !== undefined && !isObject(params.arguments)) {
        return errorResponse(id, -32602, "Tool arguments must be an object");
      }
      result = runTool(params.arguments);
      break;
    default:
      return errorResponse(id, -32601, "Method not found");
  }

  if (modern) {
    result._meta = { [namespace + "serverInfo"]: serverInfo };
    if (method !== "ping") result.resultType = "complete";
  }
  return respond(id, result);
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  let request;
  let response;
  try {
    request = JSON.parse(line);
  } catch {
    response = errorResponse(null, -32700, "Parse error");
  }
  if (!response) {
    try {
      response = handle(request);
    } catch {
      response = errorResponse(request?.id ?? null, -32603, "Internal error");
    }
  }
  if (response) process.stdout.write(JSON.stringify(response) + "\n");
}
