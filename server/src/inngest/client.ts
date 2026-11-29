import { Inngest } from "inngest";
import { env } from "../config/env.js";


const inngest = new Inngest({
  id: "carboncode-ai-agent",
  eventKey: env.INNGEST_EVENT_KEY,
  signingKey: env.INNGEST_SIGNING_KEY,
})


export default inngest;
