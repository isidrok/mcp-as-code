import ivm from "isolated-vm";
import { buildMcpGlobal } from "./bridge.js";
import type { McpClientManager } from "../mcp/client.js";
import type { McpTool, ExecutionResult } from "../types.js";

const MEMORY_LIMIT_MB = 128;
const EXECUTION_TIMEOUT_MS = 30_000;

/**
 * Execute TypeScript-like JavaScript in a fresh V8 isolate.
 *
 * The `mcp` global is injected so code can call MCP tools with
 * `await mcp.serverName.toolName(args)`. Only `console.log` output
 * is returned — intermediate results never enter the model's context.
 */
export async function executeCode(
  code: string,
  tools: McpTool[],
  manager: McpClientManager,
): Promise<ExecutionResult> {
  const start = Date.now();
  const isolate = new ivm.Isolate({ memoryLimit: MEMORY_LIMIT_MB });

  try {
    const context = await isolate.createContext();

    // Capture console.log output
    const logs: string[] = [];
    const captureLog = new ivm.Reference((...args: unknown[]) => {
      logs.push(
        args
          .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
          .join(" "),
      );
    });

    await context.evalClosure(
      `globalThis.console = { log: function() { $0.applyIgnored(undefined, [...arguments], { arguments: { copy: true } }); } };`,
      [captureLog],
      { arguments: { reference: true } },
    );

    // Inject the mcp global
    await buildMcpGlobal(context, tools, manager);

    // Wrap user code in an async IIFE so `await` works at the top level
    const wrapped = `(async () => {\n${code}\n})();`;

    let errorMessage: string | undefined;
    try {
      const script = await isolate.compileScript(wrapped);
      const resultRef = await script.run(context, {
        result: { promise: true },
        timeout: EXECUTION_TIMEOUT_MS,
      });
      // If the script returned a promise, await it
      if (resultRef && typeof resultRef === "object" && "then" in resultRef) {
        await (resultRef as Promise<unknown>);
      }
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
    }

    return {
      stdout: logs.join("\n"),
      error: errorMessage,
      durationMs: Date.now() - start,
    };
  } finally {
    isolate.dispose();
  }
}
