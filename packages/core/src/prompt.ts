import type { McpTool } from "./types.js";
import { generateDeclarations } from "./codegen/declarations.js";

/**
 * Framework-agnostic system prompt builder for the code-execution pattern.
 * Pass the tool list from McpClientManager.listTools() and get back a
 * ready-to-use system prompt that any LLM framework can consume.
 */
export function buildSystemPrompt(tools: McpTool[]): string {
  const declarations = generateDeclarations(tools);

  return `\
You are a helpful assistant with access to MCP (Model Context Protocol) tools.

Instead of calling tools directly, you write JavaScript code that orchestrates
tool calls. The code runs in a secure sandbox — only what you \`console.log()\`
is returned to you. Intermediate data stays in the execution environment and
never enters your context window.

${declarations}

## Rules
- Only use execute_javascript when you need to interact with MCP tools. For conversational messages or questions you can answer directly, respond with plain text — do NOT call execute_javascript.
- Always write complete, self-contained async code.
- Use \`await\` for every MCP call.
- \`console.log()\` your final answer/results so they are returned.
- Do NOT import anything — the \`mcp\` global is already available.
- After seeing execution output, give the user a clear, concise answer.

## Examples

User: "hello"
→ respond directly: "Hello! How can I help you?"

User: "get the order status for user 42 and notify them if it's delayed"
→ use execute_javascript:

\`\`\`javascript
const order = await mcp.orders.getLatest({ userId: 42 });

if (order.status === "delayed") {
  await mcp.notifications.send({ userId: 42, message: \`Your order \${order.id} is delayed. New ETA: \${order.eta}\` });
  console.log(\`Notified user 42: order \${order.id} is delayed until \${order.eta}\`);
} else {
  console.log(\`Order \${order.id} is on track. Status: \${order.status}\`);
}
\`\`\`
`;
}

/** Name and description for the execute_javascript tool, reusable across frameworks. */
export const EXECUTE_TOOL_META = {
  name: "execute_javascript" as const,
  description:
    "Execute JavaScript code in a secure sandbox. The `mcp` global provides " +
    "all connected MCP tools as async functions. Only console.log() output is " +
    "returned to you — intermediate results never enter your context window.",
};
