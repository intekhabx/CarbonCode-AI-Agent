import OpenAI from "openai";
import type { ChatCompletionMessageParam } from "openai/resources";
import { env } from "../../config/env.js";
import executeTool from "../tools/index.js";
import { webSearchTool } from "../tools/websearch.tool.js";
import type { Message } from "@repo/types/chat-types.js";
import { getCurrentDateAndTimeTool } from "../tools/current-datetime.tool.js";
import { CHAT_SYSTEM_PROMPT } from "./prompt.js";
import publishChatEvent from "../../lib/publish-chat-event.js";



const openai = new OpenAI({
  apiKey: env.GEMINI_API_KEY,
  baseURL: env.GEMINI_BASE_URL,
});

export async function callChatAgentLLM(userPrompt: string, history: Message[], chatId: string) {
  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: CHAT_SYSTEM_PROMPT,
    },
    ...history,
    {
      role: "user",
      content: userPrompt,
    },
  ];

  const tools = [webSearchTool, getCurrentDateAndTimeTool];


  // publishing the event to send event on the client side
  await publishChatEvent(chatId , {event: "Thinking...", done: false, result: null});

  const MAX_ITERATION = 5;

  for (let i = 0; i < MAX_ITERATION; i++) {
    let response = await openai.chat.completions.create({
      model: env.CHAT_AGENT_MODEL,
      messages,
      tool_choice: "auto",
      tools,
    });

    const assistantResponse = response.choices[0]?.message;
    if (!assistantResponse) {
      throw new Error("No response from LLM");
    }

    // Preserve assistant message and tool calls
    messages.push(assistantResponse);

    const toolCalls = assistantResponse.tool_calls ?? [];
    if (toolCalls.length === 0) {
      // publishing the event to show on client side
      await publishChatEvent(chatId , {event: "Generating Response...", done: false, result: null});

      console.log("Final Response:", assistantResponse.content);
      return assistantResponse.content;
    }

    for (const toolCall of toolCalls) {
      if (toolCall.type !== "function") continue;

      const name = toolCall.function.name;
      const toolFunction = executeTool[name as keyof typeof executeTool];

      await publishChatEvent(chatId, { event: `Calling ${name} tool...`, done: false, result: null });

      let result: unknown;

      try {
        if (!toolFunction) {
          throw new Error(`Unknown tool: ${name}`);
        }

        result = await toolFunction(JSON.parse(toolCall.function.arguments));
      } 
      catch (error) {
        result = {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        };

        await publishChatEvent(chatId, { event: `${name} failed`, done: false, result: null });
      }

      // resend tool result in the message
      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(result),
        name, //genimi me name v dena jaroori hai
      } as any);
    }
  }
}
