import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { Copy, RefreshCcw } from "lucide-react";
import PromptBox from "../components/PromptBox";
import { useChatAgent, useGetChatById } from "../hooks/useChat";
import { useUserProfile } from "../hooks/useAuth";
import { useAppStore } from "../store/appStore";
import ChatAndBuilderHeader from "../components/ChatAndBuilderHeader";
import AIMessageFormat from "../components/AIMessageFormat";
import MiniLoader from "../components/MiniLoader";



export default function ChatPage() {

  const {chatId} = useParams()
  if(!chatId){
    throw new Error("chatId dones't exist on params");
  }

  const {user} = useUserProfile();
  const {messages, chat, isError} = useGetChatById(chatId, Boolean(user));

  const navigate = useNavigate();
  if(isError){
    navigate("/");
  }

  const prompt = useAppStore((state) => state.prompt);
  const setPrompt = useAppStore((state) => state.setPrompt);
  const currentChatEvent = useAppStore((state)=> state.currentChatEvent);

  const mutation = useChatAgent();

  // The last thing the user asked, sent along when they open the builder
  // const lastPrompt = [...messages].reverse().find((message) => message.role === "user")?.content;

  const handleGenerate = (prompt: string) => {
    const userPrompt = prompt.trim();
    if (!userPrompt) return;

    setPrompt("");

    mutation.mutate({prompt: userPrompt, chatId, mode: "chat"})
  };


  const handleCopy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  };

  const handleRefresh = (text: string) => {
    handleGenerate(text);
  };


  if(!messages || !chat) {
    return <MiniLoader text="Loading..." />
  }

  return (
    <>
      <ChatAndBuilderHeader title={chat?.title} />
      <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col px-4">
        <div className="flex flex-1 flex-col gap-5 py-6">
          {messages?.map((message, idx) =>
            message.role === "user" ? (
              <div key={message.id} className="max-w-[85%] self-end">
                <div className={`rounded-[20px_20px_4px_20px] border border-coral/30 bg-crimson/25 px-4 py-3 text-white`}>
                  {message.content}
                </div>
                <button type="button" onClick={() => handleCopy(message.content)} className=" float-right mt-1.5 flex cursor-pointer items-center gap-2 rounded-xl hover:bg-muted/10 px-2 py-1.5 text-xs text-muted hover:text-white">
                  <Copy size={16} />
                </button>
              </div>
            ) : (
              <div key={message.id} className="">
                <div className="flex flex-col items-start gap-3 leading-7 text-white">
                  {/* <p>{message.content}</p> */}
                  <AIMessageFormat content={message.content} />
                </div>
                <div className="flex justify-start items-center mt-2 text-xs text-muted">
                  <button type="button" onClick={() => handleCopy(message.content)} className="cursor-pointer rounded-xl hover:bg-muted/10 px-2 py-1.5 hover:text-white">
                    <Copy size={16} />
                  </button>
                  <button type="button" onClick={() => handleRefresh(messages[idx - 1].content)} className="cursor-pointer rounded-full hover:bg-muted/10 p-1.5 hover:text-white">
                    <RefreshCcw size={16} />
                  </button>
                  <span className="ml-2">
                    { new Date(message.timestamp).toLocaleString(`en-GB`, { day: 'numeric', month: "short", hour: '2-digit', minute: '2-digit' }) }
                  </span>
                </div>
              </div>
            )
          )}

          {currentChatEvent?.chatId === chatId && currentChatEvent.event && (
            <div className="text-gray-400">
              {currentChatEvent.event}
            </div>
          )}

          {/* Hand-off to the builder */}
          {/* <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-line bg-glass p-4 backdrop-blur-[24px]">
            <div>
              <p className="font-semibold text-white">Want this as a small demo app?</p>
              <p className="text-muted">Switch to Builder and I will build it for you.</p>
            </div>
            <button type="button" onClick={() => navigate("/builder", { state: { prompt: lastPrompt } })} className="cursor-pointer whitespace-nowrap rounded-full bg-gradient-to-r from-crimson to-peach px-5 py-2.5 font-bold text-white shadow-glow transition hover:opacity-90">
              Open in Builder
            </button>
          </div> */}
        </div>

        {/* <MiniLoader /> */}

        <div className="sticky bottom-0 bg-gradient-to-t from-background via-background to-transparent py-4">
          <PromptBox onChange={setPrompt} value={prompt} onSubmit={() => handleGenerate(prompt)} height={2} />
        </div>

      </div>
    </>
  );
}
