import "dotenv/config";
import * as z from "zod";
import { createAgent, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import {
  McpClientManager,
  executeCode,
  buildSystemPrompt,
  EXECUTE_TOOL_META,
} from "core";

export class Agent {
  constructor(private manager: McpClientManager) {}

  async run(userMessage: string): Promise<string> {
    const tools = await this.manager.listTools();
    const systemPrompt = buildSystemPrompt(tools);

    const executeJavascript = tool(
      async ({ code }: { code: string }) => {
        console.error("\n[sandbox] executing...", code);
        const result = await executeCode(code, tools, this.manager);
        console.error(
          `[sandbox] done in ${result.durationMs}ms`,
          result.stdout,
        );
        if (result.error) console.error(`[sandbox] error: ${result.error}`);
        return result.error
          ? `ERROR: ${result.error}\nOUTPUT: ${result.stdout}`
          : result.stdout || "(code executed successfully, nothing was logged)";
      },
      {
        name: EXECUTE_TOOL_META.name,
        description: EXECUTE_TOOL_META.description,
        schema: z.object({
          code: z.string().describe("The JavaScript code to execute"),
        }),
      },
    );

    const model = new ChatOpenAI({
      configuration: { baseURL: process.env.BASE_URL },
      modelName: process.env.MODEL,
      apiKey: process.env.API_KEY,
    });

    const agent = createAgent({
      model,
      tools: [executeJavascript],
      systemPrompt,
    });

    const stream = await agent.stream(
      { messages: [{ role: "user", content: userMessage }] },
      { streamMode: "updates" },
    );

    let finalAnswer = "";
    for await (const chunk of stream) {
      const messages = chunk?.model_request?.messages ?? [];
      for (const msg of messages) {
        const content = msg?.content;
        const toolCalls = (msg as { tool_calls?: unknown[] })?.tool_calls ?? [];
        // Only capture text responses that aren't accompanied by tool calls
        if (typeof content === "string" && content && toolCalls.length === 0) {
          finalAnswer = content;
        }
      }
    }
    return finalAnswer;
  }
}
