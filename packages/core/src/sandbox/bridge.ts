import ivm from "isolated-vm";
import type { McpClientManager } from "../mcp/client.js";
import type { McpTool } from "../types.js";

/**
 * Inject the `mcp` global into the isolate context.
 *
 * Each MCP tool becomes a host-side async function exposed to the isolate
 * via an ivm.Reference. Inside the isolate each tool is wrapped in a
 * Promise so agent code can `await mcp.serverName.toolName(args)`.
 *
 * Uses `evalClosure` — the correct isolated-vm pattern for passing external
 * References into the isolate (ExternalCopy cannot carry References).
 */
export async function buildMcpGlobal(
  context: ivm.Context,
  tools: McpTool[],
  manager: McpClientManager,
): Promise<void> {
  // Initialize the mcp object in the isolate
  await context.eval("globalThis.mcp = {};");

  // Group by server so we initialise each namespace once
  const servers = new Set(tools.map((t) => t.server));
  for (const serverName of servers) {
    const camelServer = toCamelCase(serverName);
    await context.eval(`globalThis.mcp.${camelServer} = {};`);
  }

  // For each tool, create an ivm.Reference on the host and wire it into
  // the isolate as a Promise-returning function via evalClosure.
  for (const tool of tools) {
    const camelServer = toCamelCase(tool.server);
    const camelTool = toCamelCase(tool.name);

    // Host-side callback: receives JSON-stringified args, returns JSON result
    const hostFn = new ivm.Reference(
      async (argsJson: string): Promise<string> => {
        const args = JSON.parse(argsJson) as unknown;
        const result = await manager.callTool(tool.server, tool.name, args);
        return JSON.stringify(result);
      },
    );

    // evalClosure maps $0 → hostFn inside the isolate
    await context.evalClosure(
      `globalThis.mcp.${camelServer}.${camelTool} = function(args) {
        return new Promise(function(resolve, reject) {
          $0.apply(undefined, [JSON.stringify(args === undefined ? {} : args)], {
            arguments: { copy: true },
            result: { promise: true, copy: true }
          })
          .then(function(json) { resolve(JSON.parse(json)); })
          .catch(reject);
        });
      };`,
      [hostFn],
      { arguments: { reference: true } },
    );
  }
}

function toCamelCase(name: string): string {
  return name
    .replace(/[-_]([a-z])/g, (_, c: string) => c.toUpperCase())
    .replace(/^[A-Z]/, (c) => c.toLowerCase());
}
