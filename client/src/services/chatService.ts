import api from "./apiService";


const chatService = {
  
  callChatAgent: async({prompt, chatId}: {prompt: string, chatId: string}) => {
    const {data} = await api.post("/api/agent/chat", {prompt, chatId});
    // console.log(data);
    return data.data.streamToken;
  },

  getAllUserChats: async () => {
    const {data} = await api.get("/api/agent/chat");
    console.log(data);
    return data.data.chats;
  },

  getUserChatById: async (chatId: string) => {
    const {data} = await api.get(`/api/agent/chat/${chatId}`);
    console.log(data);
    return data.data.chat;
  },

  togglePinnedUserChat: async (chatId: string) => {
    const {data} = await api.patch(`/api/agent/chat/pin/${chatId}`);
    return data.data.chat;
  },

  deleteUserChatById: async (chatId: string) => {
    const {data} = await api.delete(`/api/agent/chat/${chatId}`);
    console.log(data);
    return data;
  },

}


export default chatService;
