import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const storage = new Map<string, string>();

const server = new Server(
  { name: "test-mcp-server", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "storage_set",
      description: "Store a string value under a key in the in-memory store.",
      inputSchema: {
        type: "object",
        properties: {
          key: { type: "string", description: "The storage key" },
          value: { type: "string", description: "The value to store" },
        },
        required: ["key", "value"],
      },
    },
    {
      name: "storage_get",
      description:
        "Retrieve the value stored under a key. Returns null if not found.",
      inputSchema: {
        type: "object",
        properties: {
          key: { type: "string", description: "The storage key to look up" },
        },
        required: ["key"],
      },
    },
    {
      name: "storage_list",
      description: "List all keys currently in the in-memory store.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "time_now",
      description: "Return the current date and time as an ISO 8601 string.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
    {
      name: "text_word_count",
      description: "Count the number of words in a string.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to count words in" },
        },
        required: ["text"],
      },
    },
    {
      name: "text_reverse",
      description: "Reverse the characters of a string.",
      inputSchema: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to reverse" },
        },
        required: ["text"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;

  switch (name) {
    case "storage_set": {
      const { key, value } = args as { key: string; value: string };
      storage.set(key, value);
      return { content: [{ type: "text", text: `Stored "${key}"` }] };
    }

    case "storage_get": {
      const { key } = args as { key: string };
      const value = storage.get(key) ?? null;
      return {
        content: [{ type: "text", text: value === null ? "null" : value }],
      };
    }

    case "storage_list": {
      const keys = Array.from(storage.keys());
      return { content: [{ type: "text", text: JSON.stringify(keys) }] };
    }

    case "time_now": {
      return { content: [{ type: "text", text: new Date().toISOString() }] };
    }

    case "text_word_count": {
      const { text } = args as { text: string };
      const count = text.trim() === "" ? 0 : text.trim().split(/\s+/).length;
      return { content: [{ type: "text", text: String(count) }] };
    }

    case "text_reverse": {
      const { text } = args as { text: string };
      return {
        content: [{ type: "text", text: [...text].reverse().join("") }],
      };
    }

    default:
      return {
        content: [{ type: "text", text: `Unknown tool: ${name}` }],
        isError: true,
      };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Test MCP server error:", err);
  process.exit(1);
});
