import ApiResponse from "../../lib/api-response.js";
import type { Request, Response } from "express";
import asyncHandler from "../../middleware/async-handler.js";
import type { AuthRequest } from "../../types/auth.type.js";
import db from "../../db/db.js";
import { chatsTable, messagesTable } from "./chat.schema.js";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import ApiError from "../../lib/api-error.js";
import inngest from "../../inngest/client.js";
import { redis, subscriber } from "../../config/redis.js";


export const findOrCreateNewChat = async ({userId, chatId, title, mode}: {userId: string, chatId: string, title: string, mode: "chat" | "builder"}) => {
  // step:1 find the existing chat and return it
    const [existingChat] = await db.select().from(chatsTable)
        .where(and(eq(chatsTable.id, chatId), eq(chatsTable.owner, userId)))
        .limit(1);

    if(existingChat){
      return existingChat;
    }

  // step:2 if existing chat doesn't exist then create a new chat
  const [newChat] = await db.insert(chatsTable).values({
    id: chatId,
    owner: userId,
    title,
    type: mode === "builder" ? "app" : "chat",
  }).returning();

  if(!newChat){
    throw ApiError.internalError("Something went wrong while creating chat");
  }

  return newChat;
}

export const getUserShortTermChatContext = async (chatId: string) => {
  // step:1 find previous 20 messages chat history to add in the history context
  const messagesArray = await db.select().from(messagesTable)
      .where(eq(messagesTable.chatId, chatId)).limit(20);

  // step:2 if the first msge was of assistant in last 20 then remove 1st one (msge should be start form user)
  const history = messagesArray.slice(messagesArray[0]?.role === "assistant" ? 1 : 0 , messagesArray.length);

  return history;
}

export const addUserOrAgentMessageInChat = async ({chatId, content, role}: {chatId: string, content: string, role: "user" | "assistant"}) => {
  // step:1 create new message (add message in the chat)
  const [message] = await db.insert(messagesTable).values({
    content,
    role,
    chatId,
  }).returning();

  if(!message){
    throw ApiError.internalError("Something went wrong while creating message");
  }

  return message;
}






export const callChatAgent = asyncHandler(
  async (req: AuthRequest, res: Response) => {
    // step:1 extract the prompt and chatId from body
    const { prompt, chatId, mode } = req.body as {prompt: string, chatId: string, mode: "chat" | "builder"};
    const userId = req.user?.sub.toString()!;

    // step:2 find the existing chat if exists,  otherwise create new one
    const title = prompt.length > 30 ? prompt.slice(0, 30) : prompt;

    // step:3 call the inngest function
    // it call then inngest function doesn't wait for result
    const {ids} = await inngest.send({
      name: "call.chat.agent",
      data: {
        userId,
        chatId,
        title,
        prompt,
        mode,
      }
    })
    // console.log(ids); // [ '01M8F59NGZYWCPVYFW0C4EBYW8' ],
    // id se event ka pta chlta h ki konsa event trigger hua h, aur koi kaam nhi h

    // step:4 create a random string and store in the redis for 5 min
    const streamToken = crypto.randomUUID();
    await redis.set(`stream-token:${streamToken}`, JSON.stringify({userId, chatId}), "EX", 600); //10min

    // step:5 send randomToken  to frontend and frontend gets another call with the random token
    ApiResponse.accepted(res, "User request has accepeted", { streamToken });
  },
);



export const getUserChatEvent = asyncHandler(async (req: AuthRequest, res: Response) => {
  // step:1 extract the temp streamToken 
  const streamToken = req.params.streamToken?.toString();
  if(!streamToken){
    throw ApiError.badRequest("Missing streamToken");
  }

  // step:2 extract the data from redis DB using streamToken
  const rawData = await redis.get(`stream-token:${streamToken}`);
  if(!rawData){
    throw ApiError.badRequest("Invalid or expired streamToken");
  }

  const {chatId, userId} = JSON.parse(rawData);

  if(!chatId || !userId || userId !== req.user?.sub.toString()!){
    throw ApiError.forbidden("Invalid chatId or Unauthorized userId");
  }

  // step:3 now the user is right then we establish a SSE connection (setting the SSE header)
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache"); //to stop the cache connection
  res.setHeader("Connection", "keep-alive"); //browser keep connection alive

  res.flushHeaders(); // to send these header to client immediatley

  const channelName = `chat-agent-event:${chatId}`;

  // step:4 cleanup function to remove listener and unsubscribe channel
  let cleaned = false;
  const cleanup = async () => {
    if(cleaned) return;

    cleaned = true;
    subscriber.removeListener("message", messageHandler);

    try {
      await subscriber.unsubscribe(channelName);
    } 
    catch(error) {
      console.error("Redis unsubscribe error:", error);
    }
  }

  // step:5 messageHanlder callback function used in the subscriber.subscribe
  const messageHandler = (channel: string, message: string) => {
    // check the chaneel is same or not where response is published
    if(channel !== channelName){
      throw ApiError.conflict("chatId doesn't match");
    }

    // extract the data that is comming from publisher channel
    const {event, done, result} = JSON.parse(message);
    console.log("Event Response: ",{event, done, result});

    // send the data to client comming from publisher channel
    res.write(`data: ${JSON.stringify({event, done, result})}\n\n`);

    // if done is true means this was the final response so close the connection
    if(done){
      void cleanup();
      res.end(); //close the connection from server
    }
  }

  // step:6 cleanup when client disconnects
  req.on("close", () => {
    console.log("Client disconnected, Connection is closed");
    void cleanup();
  })

  // First: register message listener
  subscriber.on("message", messageHandler);

  // Second: subscribe to Redis channel
  await subscriber.subscribe(channelName);
})



export const getAllUserChats = asyncHandler(async (req: AuthRequest, res: Response) => {
  // step:1 extract the userId 
  const userId = req.user?.sub.toString()!;

  // step:2 find all the chats of the user
  const chats = await db.select().from(chatsTable).where(eq(chatsTable.owner, userId))
    .orderBy(desc(chatsTable.createdAt));

  if(chats.length < 1){
    throw ApiError.notFound("User doesn't have any chats");
  }

  ApiResponse.ok(res, "All chats have been fetched", {chats});
});



export const getUserChatById = asyncHandler(async (req: AuthRequest, res: Response) => {
  // step:1 extract the userId from user and chatId from params
  const userId = req.user?.sub.toString()!;
  const chatId = req.params.chatId?.toString();
  if(!chatId || chatId.length !== 36){
    throw ApiError.badRequest("missing or invalid chatId params");
  }

  // step:2 find the chat and messages of it in the db
  const chatAndMsgObjArray = await db.select().from(chatsTable)
    .leftJoin(messagesTable, eq(chatsTable.id, messagesTable.chatId))
    .orderBy(asc(messagesTable.timestamp))
    .where(and(eq(chatsTable.owner, userId), eq(chatsTable.id, chatId)));

  if(chatAndMsgObjArray.length < 1){
    throw ApiError.notFound("Chat and Messages doesn't found");
  }

  // step:3 extract the messages and chat
  const messages = chatAndMsgObjArray.map((obj) => {
    return obj.messages
  })

  const chat = {
    id: chatAndMsgObjArray[0]?.chats.id,
    title: chatAndMsgObjArray[0]?.chats.title,
    pinned: chatAndMsgObjArray[0]?.chats.pinned,
    type: chatAndMsgObjArray[0]?.chats.type,
    createdAt: chatAndMsgObjArray[0]?.chats.createdAt,
    updatedAt: chatAndMsgObjArray[0]?.chats.updatedAt,
    owner : chatAndMsgObjArray[0]?.chats.owner,
    messages,
  }

  ApiResponse.ok(res, "Chat is fetched", {chat});
});



export const togglePinnedUserChat = asyncHandler( async (req: AuthRequest, res: Response) => {
  // step:1 extract chatId from params and chatId length is 36 because we use uuidv4
  const userId = req.user?.sub.toString()!;
  const chatId = req.params.chatId?.toString();
  if(!chatId || chatId.length !== 36){
    throw ApiError.badRequest("missing or invalid chatId params");
  }

  // step:2 find the chat and update the pinned value, if found
  const [chat] = await db.update(chatsTable)
    .set({pinned: sql`NOT ${chatsTable.pinned}`})
    .where(and(eq(chatsTable.id, chatId), eq(chatsTable.owner, userId)))
    .returning();

  if(!chat){
    throw ApiError.notFound("Chat doestn't exists");
  }

  // step:3 creating messages for pinned and unpinned
  const message = chat.pinned ? "Chat Pinned Successfully" : "Chat UnPinned Successfully";

  ApiResponse.ok(res, message, {chat});
})




export const renameUserChatTitleById = asyncHandler( async (req: AuthRequest, res: Response) => {
  // step:1 extract chatId from params and userId
  const userId = req.user?.sub.toString()!;
  const chatId = req.params.chatId?.toString();
  if(!chatId || chatId.length !== 36){
    throw ApiError.badRequest("missing or invalid chatId params");
  }

  // step:2 extract the title user want to update
  const { title } = req.body;

  // step:3 find the chat and update its title
  const [chat] = await db.update(chatsTable).set({ title })
    .where(and(eq(chatsTable.id, chatId), eq(chatsTable.owner, userId)))
    .returning();

  if(!chat){
    throw ApiError.notFound("Chat doestn't exists");
  }

  ApiResponse.ok(res, "Chat title has updated", { chat });
})




export const deleteUserChatById = asyncHandler( async (req: AuthRequest, res: Response) => {
  // step:1 extract chatId from params and userId
  const userId = req.user?.sub.toString()!;
  const chatId = req.params.chatId?.toString();
  if(!chatId || chatId.length !== 36){
    throw ApiError.badRequest("missing or invalid chatId params");
  }

  // step:2 find the chat of the user and delete, if found
  const [chat] = await db.delete(chatsTable)
    .where(and(eq(chatsTable.id, chatId), eq(chatsTable.owner, userId)))
    .returning();

  if(!chat){
    throw ApiError.notFound("Chat doesn't exists");
  }

  ApiResponse.ok(res, "Chat has deleted successfully");
})
