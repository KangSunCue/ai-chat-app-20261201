export async function readSse(
  response: Response,
  onEvent: (event: string, data: string) => void,
  signal: AbortSignal,
) {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("응답을 가져오지 못했습니다. 다시 시도해 주세요.");
  }

  const decoder = new TextDecoder();
  let buffer = "";

  try {
    const consume = () => {
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        if (!part.trim() || part.startsWith(":")) continue;
        let event = "message";
        const data: string[] = [];
        for (const line of part.split("\n")) {
          if (line.startsWith("event:")) event = line.slice(6).trim();
          else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
        }
        if (data.length > 0) onEvent(event, data.join("\n"));
      }
    };

    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) buffer += "\n\n";
        consume();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      consume();
    }
  } finally {
    reader.releaseLock();
  }
}
