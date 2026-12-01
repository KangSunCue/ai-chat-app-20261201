import { parseChatServers, streamChatAnswer } from "@/lib/chat-mcp";
import { parseChatRequest } from "@/lib/chat-types";
import { geminiStatus, publicGeminiMessage } from "@/lib/gemini";

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();

  if (!apiKey || !model) {
    return Response.json(
      { message: "채팅 서버가 설정되지 않았습니다." },
      { status: 500 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { message: "요청 형식이 올바르지 않습니다." },
      { status: 400 },
    );
  }

  const messages = parseChatRequest(body);
  const servers = parseChatServers(body);
  if (!messages || !servers) {
    return Response.json({ message: "요청을 처리할 수 없습니다." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
        );
      };

      try {
        send("status", { phase: "started" });
        await streamChatAnswer({
          messages,
          servers,
          apiKey,
          model,
          signal: request.signal,
          send,
        });
        if (!request.signal.aborted) send("done", {});
      } catch (error) {
        if (!request.signal.aborted) {
          send("error", { message: publicGeminiMessage(geminiStatus(error)) });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // The stream is already closed when the client aborts.
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
