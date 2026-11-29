import tokenStoreService from "../services/tokenStoreService";


const BASE_URL = import.meta.env.VITE_API_BASE_URL;

const getChatAgentStream = async ( streamToken: string, onMessage: (data: any) => void ) => {

  // step:1 call SSE endpoint
  const response = await fetch(`${BASE_URL}/api/agent/event/${streamToken}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${tokenStoreService.getAccessToken()}`,
        Accept: "text/event-stream"
      }
    }
  );

  // step:2 check response
  if(!response.ok){
    throw new Error("Failed to connect to chat stream");
  }

  if(!response.body){
    throw new Error("Stream response is empty");
  }

  // step:3 get stream reader
  const reader = response.body.getReader();
  const decoder = new TextDecoder();

  let buffer = "";

  // step:4 continuously read incoming data
  while(true){

    const {done, value} = await reader.read();

    if(done) break;

    buffer += decoder.decode(value, {stream: true});

    const events = buffer.split(/\r?\n\r?\n/);

    buffer = events.pop() ?? "";

    // step:5 process received events
    for(const event of events){

      const dataLine = event
        .split(/\r?\n/)
        .find(line => line.startsWith("data:"));

      if(!dataLine) continue;

      const data = JSON.parse(dataLine.slice(5).trim());

      // step:6 return received data through callback
      onMessage(data);

      // step:7 stop when done is true
      if(data.done === true){
        await reader.cancel();
        return;
      }
    }
  }

  reader.releaseLock();
};

export default getChatAgentStream;
