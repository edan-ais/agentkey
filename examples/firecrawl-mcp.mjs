// AgentKey + Firecrawl MCP server: connect an agent to Firecrawl's hosted MCP
// server with the API key coming from the owner's AgentKey vault instead of a
// config file or .env. One dependency-free example: initialize, list tools,
// then scrape a page through the firecrawl_scrape tool.
//
// Setup:
//   npm install tryagentkey
//   npx tryagentkey secret set FIRECRAWL_API_KEY   # paste your fc-... key once
// Run:
//   node examples/firecrawl-mcp.mjs https://firecrawl.dev
//
// Tested with tryagentkey 0.6.2 on Node 22.
import { agentkey } from "tryagentkey";

const MCP_URL = "https://mcp.firecrawl.dev/v2/mcp";

const ak = await agentkey(); // Free Local Mode. No account needed.
const apiKey = await ak.vault.getSecret("FIRECRAWL_API_KEY");
if (!apiKey) {
  console.error(
    "No FIRECRAWL_API_KEY in the AgentKey vault. Add it once with:\n" +
      "  npx tryagentkey secret set FIRECRAWL_API_KEY"
  );
  process.exit(1);
}

let sessionId;
let nextId = 1;
async function rpc(method, params, { notify = false } = {}) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${apiKey}`,
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  const res = await fetch(MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      ...(notify ? {} : { id: nextId++ }),
      method,
      ...(params ? { params } : {}),
    }),
  });
  const newSession = res.headers.get("mcp-session-id");
  if (newSession) sessionId = newSession;
  if (notify || res.status === 202) return null;
  if (!res.ok) throw new Error(`MCP ${method} failed: ${res.status} ${await res.text()}`);
  const text = await res.text();
  if (text.startsWith("event:") || text.includes("\ndata:") || text.startsWith("data:")) {
    const dataLine = text
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).trim())
      .join("");
    return JSON.parse(dataLine);
  }
  return JSON.parse(text);
}

await rpc("initialize", {
  protocolVersion: "2025-03-26",
  capabilities: {},
  clientInfo: { name: "agentkey-firecrawl-example", version: "1.0.0" },
});
await rpc("notifications/initialized", null, { notify: true });

const { result: listResult } = await rpc("tools/list");
const toolNames = listResult.tools.map((t) => t.name);
console.log(`Connected to Firecrawl MCP. Tools: ${toolNames.join(", ")}`);

const scrapeTool = toolNames.find((n) => /scrape/i.test(n));
if (!scrapeTool) throw new Error("No scrape tool offered by this Firecrawl MCP server");

const url = process.argv[2] ?? "https://firecrawl.dev";
const { result } = await rpc("tools/call", {
  name: scrapeTool,
  arguments: { url, formats: ["markdown"] },
});
const out = result?.content?.map((c) => c.text ?? "").join("\n") ?? JSON.stringify(result);
console.log(`Scraped ${url} via ${scrapeTool}:`);
console.log(out.slice(0, 400));
