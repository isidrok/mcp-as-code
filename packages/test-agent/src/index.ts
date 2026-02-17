import "dotenv/config";
import { readFileSync, existsSync } from "fs";
import { createInterface } from "readline";
import { McpClientManager } from "core";
import type { McpConfig } from "core";
import { Agent } from "./agent.js";

function loadConfig(): McpConfig {
  const candidates = [
    "mcp.config.json",
    "../mcp.config.json",
    "../../mcp.config.json",
  ];
  for (const p of candidates) {
    if (existsSync(p)) {
      return JSON.parse(readFileSync(p, "utf-8")) as McpConfig;
    }
  }
  throw new Error("mcp.config.json not found.");
}

async function main() {
  const config = loadConfig();

  console.error("[test-agent] connecting to MCP servers...");
  const manager = new McpClientManager();
  await manager.connect(config.servers);
  console.error("[test-agent] connected.");

  const agent = new Agent(manager);
  const query = process.argv[2];

  if (query) {
    const answer = await agent.run(query);
    console.log(answer);
    await manager.disconnect();
    process.exit(0);
  } else {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    console.log('test-agent REPL. Type your query or "exit" to quit.');

    const askNext = () => {
      rl.question("\n> ", async (input) => {
        const trimmed = input.trim();
        if (!trimmed || trimmed === "exit") {
          await manager.disconnect();
          rl.close();
          return;
        }
        try {
          const answer = await agent.run(trimmed);
          console.log("\n" + answer);
        } catch (err) {
          console.error("Error:", err instanceof Error ? err.message : err);
        }
        askNext();
      });
    };

    askNext();
  }
}

main().catch((err) => {
  console.error("Fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
