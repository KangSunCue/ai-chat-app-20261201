import { ApiError, GoogleGenAI, type Content } from "@google/genai";
import type { ChatRequestMessage } from "@/lib/chat-types";

export function publicGeminiMessage(status: number | undefined) {
  if (status === 400) return "요청을 처리할 수 없습니다.";
  if (status === 401 || status === 403) return "API 키를 확인할 수 없습니다.";
  if (status === 429) return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  if (status !== undefined && status >= 500) {
    return "모델 서버에 문제가 있습니다. 다시 시도해 주세요.";
  }
  return "응답을 가져오지 못했습니다. 다시 시도해 주세요.";
}

export function geminiStatus(error: unknown) {
  return error instanceof ApiError ? error.status : undefined;
}

export function toGeminiContents(messages: ChatRequestMessage[]): Content[] {
  return messages.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
}

export function createGeminiClient(apiKey: string) {
  return new GoogleGenAI({ apiKey });
}

export function geminiStreamConfig(abortSignal: AbortSignal) {
  return {
    abortSignal,
    httpOptions: {
      timeout: 180_000,
      retryOptions: {
        attempts: 3,
        initialDelay: 0.5,
        maxDelay: 4,
      },
    },
  };
}
