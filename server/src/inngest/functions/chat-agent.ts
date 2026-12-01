import { callChatAgentLLM } from "../../agent/chat-agent/agent.js";
import { analyzeUserMemoryWithLLM, createOrUpdateMemoriesInDB, generateVectorEmbeddings, searchUserMemories } from "../../agent/memory/memory.js";
import ApiError from "../../lib/api-error.js";
import publishChatEvent from "../../lib/publish-chat-event.js";
import { addUserOrAgentMessageInChat, findOrCreateNewChat, getUserShortTermChatContext } from "../../modules/chat/chat.controller.js";
import inngest from "../client.js";

export const chatAgentFunction = inngest.createFunction(
  {
    id: "chat-agent",
    retries: 3,
    triggers: [{event: "call.chat.agent"}]
  },
  async ({event, step}) => {
    // destructuring the event to get the payload that is comming when this fnc is triggered
    const {userId, chatId, title, prompt} = event.data;

    // step1
    const chat = await step.run("find-or-create-newchat", async () => {
      return await findOrCreateNewChat({userId, chatId, title});
    })

    // step2
    const history = await step.run("get-short-term-chat-history", async () => {
      return await getUserShortTermChatContext(chat.id);
    })

    // we are conveting the timestamp's datatype into Date because when we return data from inngest step Date becomes string (so we reconvert into Date)
    const formattedHistory = history.map((message) => {
      return {
        ...message,
        timestamp: new Date(message.timestamp),
      }
    });

    // step3
    const message = await step.run("add-user-message-in-chat", async () => {
      return await addUserOrAgentMessageInChat({chatId: chat.id, content: prompt, role: "user"});
    });

    // step4
    const embeddings = await step.run("generate-embeddings-of-user_prompt", async () => {
      return await generateVectorEmbeddings(prompt);
    });

    // step5
    const memories = await step.run("search-related-data-in-longterm_memory", async () => {
      return await searchUserMemories(embeddings, userId);
    });

    // creating a updated userPrompt with the current prompt and its related memory
    const userPrompt = JSON.stringify({currenUserPrompt: prompt, existingMemories: memories});

    // step6 - we are running two workers in parallel, one is for managing longterm memory and another is for calling the chat agent LLM and getting the response
    await Promise.all([
      // Worker 1: manage longterm memory
      (async () => {
        // step1 of worker1
        const response = await step.run("analyze-user-longterm_memory", async () => {
          return await analyzeUserMemoryWithLLM(userPrompt, formattedHistory);
        })

        // step2 of worker1
        await step.run("upsert-memory-based_on-user_prompt", async () => {
          await createOrUpdateMemoriesInDB(response, userId, message.id);
        })

      })(),

      // Worker 2: call the chat agent LLM and get the response
      (async () => {
        // step1 of worker2
        const result = await step.run("call-chat-agent-llm", async () => {
          return await callChatAgentLLM(userPrompt, formattedHistory, chat.id);
        })

        if(!result){
          throw ApiError.badRequest("Agent is getting high traffic");
        }

        // step2 of worker2
        await step.run("add-agent-response-in-chat", async () => {
          await addUserOrAgentMessageInChat({chatId: chat.id, content: result, role: "assistant"});
        })

        // step:3 - add another step to publish the result 
        return await step.run("publish-final-event-with-result", async () => {
          return await publishChatEvent(chatId, {event: "completed", done: true, result: result});
        })
      })()

    ])

  }
)
