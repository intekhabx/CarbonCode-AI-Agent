import { z } from "zod";


export const callChatAgentInputSchemaDto = z.object({
  prompt: z.string().min(1, "Prompt must be at least 1 character"),
  chatId: z.uuidv4("Invalid chatId format"),
  mode: z.enum(["chat", "builder"]).default("chat"),
})


export const renameUserChatTitleInputSchemaDto = z.object({
  title: z.string().min(2, "Title must be atleast 2 character").max(30, "Title should be less than 30 character"),
})
