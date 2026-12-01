import { AuthGate } from "@/app/auth-gate";
import { ChatScreen } from "@/app/chat-screen";

export default function Home() {
  const model = process.env.GEMINI_MODEL?.trim() || "Gemini";
  return (
    <AuthGate>
      <ChatScreen model={model} />
    </AuthGate>
  );
}
