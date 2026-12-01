import { connectInputError, parseMcpAction, CALL_FAILURE, MISSING_CONNECTION } from "@/lib/mcp-request";
import { callTool, closeSession, getPrompt, McpFailure, McpMissing, openSession, readResource } from "@/lib/mcp-session";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return error("요청 형식이 올바르지 않습니다.", 400);
  }

  const action = parseMcpAction(body);
  if (!action) return error("요청을 처리할 수 없습니다.", 400);

  try {
    if (action.action === "connect") {
      const message = connectInputError(action);
      if (message) return error(message, 400);
      const opened = await openSession(action);
      if (request.signal.aborted) {
        await closeSession(opened.connectionId);
        return new Response(null, { status: 499 });
      }
      return Response.json(opened);
    }
    if (action.action === "disconnect") {
      const closed = await closeSession(action.connectionId);
      if (!closed) return error(MISSING_CONNECTION, 404);
      return Response.json({ ok: true });
    }
    if (action.action === "callTool") {
      return Response.json({ result: await callTool(action.connectionId, action.name, action.arguments) });
    }
    if (action.action === "getPrompt") {
      return Response.json({ result: await getPrompt(action.connectionId, action.name, action.arguments) });
    }
    return Response.json({ result: await readResource(action.connectionId, action.uri) });
  } catch (caught) {
    if (caught instanceof McpMissing) return error(MISSING_CONNECTION, 404);
    if (caught instanceof McpFailure) return error(caught.message, 502);
    return error(CALL_FAILURE, 502);
  }
}

function error(message: string, status: number) {
  return Response.json({ message }, { status });
}
