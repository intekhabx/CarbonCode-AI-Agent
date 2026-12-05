import { analyzeUserMemoryWithLLM, createOrUpdateMemoriesInDB } from "../../agent/memory/memory.js";
import type { Message } from "@repo/types/chat-types.js";
import inngest from "../client.js";

export const chatMemoryFunction = inngest.createFunction(
  {
    id: "chat-memory",
    retries: 3,
    triggers: [{event: "call.chat.memory"}],
  },
  async ({event, step}) => {
    // extracting the payload data from event 
    const {userId, messageId, userPrompt, history} = event.data;

    // we have already received the formattedHistory in history from chat-agnet fnc, but phir se hmlg reformat kr rhe h Date me taaki koi risk na len
    const formattedHistory: Message[] = history.map((message: Message) => ({
      ...message,
      timestamp: new Date(message.timestamp),
    }));

    // step1
    const response = await step.run("analyze-user-longterm-memory", async () => {
      return await analyzeUserMemoryWithLLM(userPrompt, formattedHistory);
    });

    // step2
    await step.run("upsert-memory-based-on-user-prompt", async () => {
      await createOrUpdateMemoriesInDB(response, userId, messageId);
    });
  }
);
