# App Router

## Module Context

`app`은 채팅 화면과 서버 Route Handler를 담는다. 페이지는 기본적으로 서버 컴포넌트다. UI 프리미티브는 `components`에 있고, 여기서는 조합만 한다.

## Tech Stack & Constraints

- Cache Components가 켜져 있다. 동적 데이터를 피하려고 `cacheComponents`를 끄지 않는다. `cookies`, `headers`, 비캐시 `fetch`, 현재 시각을 넣기 전에 Next.js Cache Components의 동적 경계를 따른다.
- `partialPrefetching`이 켜져 있다. 프리페치를 끄려고 이 설정을 바꾸지 않는다.
- LLM과 MCP는 `route.ts`에서만 호출한다. 스트림 엔드포인트는 `app/api/chat/stream/route.ts`로 둔다.
- 새 화면은 Tailwind 시맨틱 토큰(`bg-background`, `text-foreground`)을 사용한다. `zinc-*` 팔레트를 기본 스타일로 쓰지 않는다.
- 폰트 변수는 루트 레이아웃의 `--font-sans`(Geist)와 `--font-geist-mono`다. 이름을 바꾸지 않는다.

## Implementation Patterns

- 입력, 스트림 소비, Supabase 저장만 `"use client"`로 분리한다.
- `/inspector`는 MCP 인스펙터 화면이다. 연결, 목록, 호출의 실제 MCP 요청은 이 화면에서 직접 보내지 않고 `app/api/mcp/route.ts`에서만 처리한다.
- 채팅과 `/inspector`는 비밀번호 로그인이 끝난 세션에서만 연다. 가입 응답과 확인 링크의 세션은 버리고 로그인 화면으로 되돌린다. 화면은 `app/auth-gate.tsx`와 `app/auth-screen.tsx`다.
- 채팅 셸은 왼쪽 채팅방 목록, 위쪽 모델/서버 진입, 가운데 타임라인, 아래 입력으로 구성한다. 끝난 어시스턴트 답변만 마크다운으로 렌더하고, 스트리밍 중에는 텍스트로 보여 이전 답변을 다시 그리지 않는다. 모델이 거절하는 사고 설정은 보내지 않는다. 답변이 없던 질문은 다시 보낼 때 한 개로 맞추고, 빈 응답이나 실패는 입력창 위 짧은 오류로 남긴다.
- 입력창의 `/`는 프롬프트 힌트다. 슬래시 명령 파서를 만들지 않는다.
- SSE는 청크가 도착하는 대로 타임라인에 반영하고, 취소는 `AbortController`로 연결한다.
- Supabase 저장은 `lib/chat-storage.ts`, `lib/chat-rooms.ts`, `lib/inspector-storage.ts`에만 둔다. 메시지 저장은 선택된 방만 바꾸고, MCP 설정은 로그인한 사용자 행만 바꾼다. 세션 UI에 대화가 그 계정의 채팅방에 저장된다는 안내를 둔다.
- Route Handler 실패는 상태 코드와 짧은 사용자 메시지로 반환한다. 프로바이더 응답 본문과 키는 넣지 않는다.

## Testing Strategy

이 디렉터리 전용 테스트 러너는 없다. 변경한 라우트를 `pnpm dev`로 열고 전송, 스트리밍, 취소, 빈 입력, 오류 상태를 확인한다. 린트와 타입 체크는 루트 명령을 사용한다.

## Local Golden Rules

- 클라이언트에서 Gemini 또는 MCP 엔드포인트로 직접 요청하지 않는다.
- 서버 전용 모듈을 클라이언트 컴포넌트가 import하지 않게 둔다.
- 브라우저 Supabase 클라이언트는 `lib/supabase-client.ts`에만 둔다. 인증 세션도 그 클라이언트에만 둔다. `cookies()`와 서버 Route Handler의 DB 세션 저장소는 추가하지 않는다.
- `layout.tsx`의 폰트 변수와 `globals.css`의 `@theme` 연결을 끊지 않는다.
