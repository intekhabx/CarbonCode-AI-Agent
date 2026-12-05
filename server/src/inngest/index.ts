import { serve } from "inngest/express";
import inngest from "./client.js";
import { chatAgentFunction } from "./functions/chat-agent.js";
import { chatMemoryFunction } from "./functions/chat-memory.js";


const serveInngest = serve({
  client: inngest,
  functions: [chatAgentFunction, chatMemoryFunction]
})

export default serveInngest;
