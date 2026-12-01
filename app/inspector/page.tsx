import type { Metadata } from "next";
import { InspectorScreen } from "@/app/inspector/inspector-screen";

export const metadata: Metadata = {
  title: "MCP 인스펙터",
  description: "MCP 서버의 도구, 프롬프트, 리소스를 살펴봅니다.",
};

export default function InspectorPage() {
  return <InspectorScreen />;
}
