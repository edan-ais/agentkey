// AgentKey + Firecrawl API: the agent reads the Firecrawl API key from the
// owner's AgentKey vault, then scrapes with Firecrawl's public API. The key
// is stored once, shared by every agent on this machine, and never sits in
// code, prompts or .env.
//
// Setup:
//   npm install tryagentkey
//   npx tryagentkey secret set FIRECRAWL_API_KEY   # paste your fc-... key once
// Run:
//   node examples/firecrawl-scrape.mjs https://firecrawl.dev
//
// Tested with tryagentkey 0.6.2 on Node 22.
import { agentkey } from "tryagentkey";

const ak = await agentkey(); // Free Local Mode. No account needed.
const apiKey = await ak.vault.getSecret("FIRECRAWL_API_KEY");
if (!apiKey) {
  console.error(
    "No FIRECRAWL_API_KEY in the AgentKey vault. Add it once with:\n" +
      "  npx tryagentkey secret set FIRECRAWL_API_KEY"
  );
  process.exit(1);
}

const url = process.argv[2] ?? "https://firecrawl.dev";
const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  },
  body: JSON.stringify({ url, formats: ["markdown"] }),
});
if (!res.ok) {
  throw new Error(`Firecrawl scrape failed: ${res.status} ${await res.text()}`);
}

const { data } = await res.json();
console.log(`Scraped ${url} -> ${data.markdown.length} chars of markdown:`);
console.log(data.markdown.slice(0, 400));
