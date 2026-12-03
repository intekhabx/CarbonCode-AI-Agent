import { create } from "zustand";
import { persist } from "zustand/middleware";


type AppStoreType = {
  isSidebarOpen: boolean;
  toggleSidebar: () => void;

  isPopupOpen: boolean;
  setIsPopupOpen: (value: boolean) => void;

  renamePopupBox: {isOpen: boolean, chatId: string, title: string};
  setRenamePopupBox: ({isOpen, chatId, title}: {isOpen: boolean, chatId: string, title: string}) => void;

  mode: "builder" | "chat";
  setMode: (mode: "builder" | "chat") => void;

  prompt: string;
  setPrompt: (value: string) => void;

  currentChatEvent: { chatId: string; event: string } | null;
  setCurrentChatEvent: (chatId: string, event: string) => void;
  clearCurrentChatEvent: (chatId: string) => void; //we don't just make it null because we want to make sure that the event is cleared only for the current chat and not for any other chat
}



// persist is used to store the data in localstorage also
export const useAppStore = create<AppStoreType>()(
  persist(
    (set) => ({
      isSidebarOpen: false,
      toggleSidebar: () => set((state) => ({isSidebarOpen: !state.isSidebarOpen})),

      isPopupOpen: false,
      setIsPopupOpen: (value)=> set(() => ({isPopupOpen: value})),

      renamePopupBox: {isOpen: false, chatId: "", title: ""},
      setRenamePopupBox: ({isOpen, chatId, title})=> set(() => ({renamePopupBox: {isOpen, chatId, title}})),
  
      mode: "chat",
      setMode: (mode) => set({ mode }),
  
      prompt: "",
      setPrompt: (value) => set({ prompt: value }),

      currentChatEvent: null,
      setCurrentChatEvent: (chatId, event) => set({ currentChatEvent: { chatId, event } }),
      clearCurrentChatEvent: (chatId) => set((state) =>
        state.currentChatEvent?.chatId === chatId ? { currentChatEvent: null } : state
      ),

    }),
    {
      name: "app-store",
      partialize: (state) => ({ //inside patialize data is stored in the localstorage
        isSidebarOpen: state.isSidebarOpen,
        mode: state.mode,
      })
    }
  )
);
