import type { McpTool } from "../types.js";

type JsonSchema = Record<string, unknown>;

/** Convert a JSON Schema type definition to a TypeScript type string */
function schemaToTs(schema: JsonSchema, indent = 0): string {
  const pad = "  ".repeat(indent);

  if (!schema || typeof schema !== "object") return "unknown";

  const type = schema["type"] as string | undefined;
  const anyOf = schema["anyOf"] as JsonSchema[] | undefined;
  const oneOf = schema["oneOf"] as JsonSchema[] | undefined;
  const enumValues = schema["enum"] as unknown[] | undefined;

  if (enumValues) {
    return enumValues.map((v) => JSON.stringify(v)).join(" | ");
  }

  if (anyOf || oneOf) {
    const variants = (anyOf ?? oneOf)!;
    return variants.map((v) => schemaToTs(v, indent)).join(" | ");
  }

  if (type === "string") return "string";
  if (type === "number" || type === "integer") return "number";
  if (type === "boolean") return "boolean";
  if (type === "null") return "null";

  if (type === "array") {
    const items = schema["items"] as JsonSchema | undefined;
    return items ? `Array<${schemaToTs(items, indent)}>` : "unknown[]";
  }

  if (type === "object" || schema["properties"]) {
    const properties = schema["properties"] as Record<string, JsonSchema> | undefined;
    const required = (schema["required"] as string[] | undefined) ?? [];
    const additionalProperties = schema["additionalProperties"];

    if (!properties || Object.keys(properties).length === 0) {
      if (additionalProperties && typeof additionalProperties === "object") {
        return `Record<string, ${schemaToTs(additionalProperties as JsonSchema, indent)}>`;
      }
      return "Record<string, unknown>";
    }

    const innerPad = "  ".repeat(indent + 1);
    const lines = Object.entries(properties).map(([key, propSchema]) => {
      const optional = required.includes(key) ? "" : "?";
      const desc = (propSchema as { description?: string }).description;
      const comment = desc ? `${innerPad}/** ${desc} */\n` : "";
      return `${comment}${innerPad}${key}${optional}: ${schemaToTs(propSchema, indent + 1)}`;
    });
    return `{\n${lines.join(";\n")};\n${pad}}`;
  }

  return "unknown";
}

/** Convert a tool name like "calculator_evaluate" to a camelCase method name */
function toCamelCase(name: string): string {
  return name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** Convert a server name like "test-mcp-server" or "google-drive" to camelCase */
function serverToCamelCase(name: string): string {
  return name
    .replace(/[-_]([a-z])/g, (_, c: string) => c.toUpperCase())
    .replace(/^[A-Z]/, (c) => c.toLowerCase());
}

/**
 * Generate a TypeScript ambient declaration string for the `mcp` global.
 * This is injected into the system prompt so the model knows the exact API.
 */
export function generateDeclarations(tools: McpTool[]): string {
  // Group tools by server
  const byServer = new Map<string, McpTool[]>();
  for (const tool of tools) {
    const list = byServer.get(tool.server) ?? [];
    list.push(tool);
    byServer.set(tool.server, list);
  }

  const serverBlocks: string[] = [];
  for (const [serverName, serverTools] of byServer) {
    const camelServer = serverToCamelCase(serverName);
    const methods: string[] = [];

    for (const tool of serverTools) {
      const camelTool = toCamelCase(tool.name);
      const desc = tool.description ? `  /** ${tool.description} */\n` : "";

      const inputSchema = tool.inputSchema as JsonSchema;
      const properties = inputSchema["properties"] as Record<string, JsonSchema> | undefined;
      const hasProps = properties && Object.keys(properties).length > 0;

      const inputType = hasProps ? schemaToTs(inputSchema, 1) : "{}";
      methods.push(
        `${desc}  ${camelTool}(input: ${inputType}): Promise<unknown>;`
      );
    }

    serverBlocks.push(
      `  ${camelServer}: {\n${methods.join("\n")}\n  };`
    );
  }

  return [
    "// MCP tools available in the sandbox as the `mcp` global:",
    "declare const mcp: {",
    serverBlocks.join("\n"),
    "};",
    "",
    "// `console.log()` output is returned to the model — log your final results.",
    "// Intermediate data processed in code never reaches the model's context.",
  ].join("\n");
}
