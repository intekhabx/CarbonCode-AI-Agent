import type { ChatAgentEventData } from "@repo/types/chat-types.js";
import { publisher } from "../config/redis.js";


export default async function publishChatEvent(chatId: string, data: ChatAgentEventData) {
  await publisher.publish(`chat-agent-event:${chatId}`, JSON.stringify(data));
}
