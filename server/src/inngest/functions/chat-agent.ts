import { callChatAgentLLM } from "../../agent/chat-agent/agent.js";
import inputGuardrail from "../../agent/guardrails/input-guardrail.js";
import { generateVectorEmbeddings, searchUserMemories } from "../../agent/memory/memory.js";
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
    const {userId, chatId, title, prompt, mode} = event.data;

    // step:1
    const history = await step.run("get-short-term-chat-history", async () => {
      return await getUserShortTermChatContext(chatId);
    })

    // we are conveting the timestamp's datatype into Date because when we return data from inngest step, Date becomes string (so we reconvert into Date)
    const formattedHistory = history.map((message) => {
      return {
        ...message,
        timestamp: new Date(message.timestamp),
      }
    });

    // step2
    const inputGuard = await step.run("input-guardrail-validation", async () => {
      await publishChatEvent(chatId, { event: "Validating input...", done: false, result: null });
      return await inputGuardrail(prompt, formattedHistory, mode);
    })

    if(!inputGuard.allowed){
      // throw new Error(inputGuard.reason || "Your input is restricted by guardrail");
      return await publishChatEvent(chatId, {event: "completed", done: true, result: inputGuard.reason});
    }

    // step3
    const chat = await step.run("find-or-create-newchat", async () => {
      return await findOrCreateNewChat({userId, chatId, title, mode});
    })

    // step4
    const message = await step.run("add-user-message-in-chat", async () => {
      return await addUserOrAgentMessageInChat({chatId: chat.id, content: prompt, role: "user"});
    });

    // step5
    const embeddings = await step.run("generate-embeddings-of-user_prompt", async () => {
      return await generateVectorEmbeddings(prompt);
    });

    // step6
    const memories = await step.run("search-related-data-in-longterm_memory", async () => {
      return await searchUserMemories(embeddings, userId);
    });

    // creating a updated userPrompt with the current prompt and its related memory
    const userPrompt = JSON.stringify({currenUserPrompt: prompt, existingMemories: memories});

    //step7 - Run longterm memory processing in a separate Inngest function so it cannot delay the chat response.
    await step.run("run-another-inngest_function-longterm_memory-analysis", async () => {
      await inngest.send({
        name: "call.chat.memory",
        data: {
          userId,
          messageId: message.id,
          userPrompt,
          history: formattedHistory,
        },
      });
    });

    // step8
    const result = await step.run("call-chat-agent-llm", async () => {
      return await callChatAgentLLM(userPrompt, formattedHistory, chat.id);
    });

    if(!result){
      throw ApiError.badRequest("Agent is getting high traffic");
    }

    // step9
    await step.run("add-agent-response-in-chat", async () => {
      await addUserOrAgentMessageInChat({chatId: chat.id, content: result, role: "assistant"});
    });

    //step10 - add another step to publish the result 
    await step.run("publish-final-event-with-result", async () => {
      return await publishChatEvent(chatId, {event: "completed", done: true, result});
    });

  }
)
