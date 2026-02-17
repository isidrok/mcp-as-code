import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import type { McpServerConfig, McpTool } from "../types.js";

interface ConnectedServer {
  config: McpServerConfig;
  client: Client;
}

export class McpClientManager {
  private servers = new Map<string, ConnectedServer>();

  async connect(configs: McpServerConfig[]): Promise<void> {
    await Promise.all(configs.map((cfg) => this.connectOne(cfg)));
  }

  private async connectOne(config: McpServerConfig): Promise<void> {
    const client = new Client(
      { name: "mcp-as-code", version: "0.1.0" },
      { capabilities: {} }
    );

    let transport;
    if (config.transport === "stdio") {
      if (!config.command) throw new Error(`Server "${config.name}" requires a command`);
      transport = new StdioClientTransport({
        command: config.command,
        args: config.args ?? [],
        env: config.env,
      });
    } else {
      if (!config.url) throw new Error(`Server "${config.name}" requires a url`);
      transport = new SSEClientTransport(new URL(config.url));
    }

    await client.connect(transport);
    this.servers.set(config.name, { config, client });
  }

  async listTools(): Promise<McpTool[]> {
    const results: McpTool[] = [];
    for (const [serverName, { client }] of this.servers) {
      const { tools } = await client.listTools();
      for (const tool of tools) {
        results.push({
          server: serverName,
          name: tool.name,
          description: tool.description,
          inputSchema: (tool.inputSchema as Record<string, unknown>) ?? {},
        });
      }
    }
    return results;
  }

  async callTool(
    serverName: string,
    toolName: string,
    args: unknown
  ): Promise<unknown> {
    const server = this.servers.get(serverName);
    if (!server) throw new Error(`Unknown MCP server: "${serverName}"`);

    const result = await server.client.callTool({
      name: toolName,
      arguments: args as Record<string, unknown>,
    });

    // Extract text content from the result
    if (Array.isArray(result.content)) {
      const parts = result.content
        .filter((c: { type: string }) => c.type === "text")
        .map((c: { type: string; text: string }) => c.text);
      const text = parts.join("\n");
      // Try to parse JSON, fall back to raw string
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }
    return result.content;
  }

  async disconnect(): Promise<void> {
    await Promise.all(
      [...this.servers.values()].map(({ client }) => client.close())
    );
    this.servers.clear();
  }
}
