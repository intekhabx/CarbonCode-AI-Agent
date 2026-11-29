import { serve } from "inngest/express";
import inngest from "./client.js";
import { chatAgentFunction } from "./functions/chat-agent.js";


const serveInngest = serve({
  client: inngest,
  functions: [chatAgentFunction]
})

export default serveInngest;
