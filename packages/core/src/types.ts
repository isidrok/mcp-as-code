export interface McpServerConfig {
  /** Identifier used as the namespace in the sandbox: `mcp.<name>.<tool>()` */
  name: string;
  transport: "stdio" | "sse";
  /** stdio only: executable to spawn */
  command?: string;
  /** stdio only: args for the command */
  args?: string[];
  /** stdio only: extra env vars */
  env?: Record<string, string>;
  /** sse only: URL of the SSE endpoint */
  url?: string;
}

export interface McpConfig {
  llm: {
    baseURL: string;
    apiKey: string;
    model: string;
  };
  servers: McpServerConfig[];
}

export interface McpTool {
  /** Server name (matches McpServerConfig.name) */
  server: string;
  /** Original tool name from the MCP server */
  name: string;
  description?: string;
  // JSON Schema object
  inputSchema: Record<string, unknown>;
}

export interface ExecutionResult {
  stdout: string;
  error?: string;
  durationMs: number;
}
