# AGENTS.md

## Operational Commands

패키지 매니저는 pnpm이다. `packageManager`는 `pnpm@12.23.0`이다. npm, yarn, bun으로 설치하거나 lockfile을 추가하지 않는다.

- 설치: `pnpm install`
- 개발 서버: `pnpm dev` (http://localhost:3000)
- 린트: `pnpm lint`
- 프로덕션 빌드: `pnpm build`
- 프로덕션 실행: `pnpm start`
- 타입 체크: `pnpm exec tsc --noEmit`
- UI 프리미티브 추가: `pnpm dlx shadcn@latest add <component>`

`typecheck`, `format`, `test` 스크립트는 없다. 없는 스크립트를 만들거나 호출하지 않는다. 포매터도 없다.

비밀 값은 `.env.local`에만 둔다. 예: `GEMINI_API_KEY`, `GEMINI_MODEL`. `.env*`는 gitignore 대상이다.

## Golden Rules

Immutable:

- Gemini와 MCP 호출은 서버 Route Handler에서만 한다. 클라이언트 컴포넌트에서 직접 호출하지 않는다.
- API 키를 소스, 로그에 넣지 않는다. `NEXT_PUBLIC_`으로 LLM 키를 노출하지 않는다. Supabase는 `NEXT_PUBLIC_SUPABASE_URL`과 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`만 브라우저에서 쓴다.
- 채팅방, 메시지, MCP 서버 설정은 로그인한 사용자만 Supabase에 저장한다. 익명 쓰기는 없다. 브라우저 클라이언트는 `lib/supabase-client.ts`에만 두고, 세션은 그 클라이언트에만 둔다. `cookies()`와 서버 세션 저장소, 서비스 롤 키, ORM, Supabase CLI는 추가하지 않는다.
- 모든 소스 파일은 500줄을 넘기지 않는다. 넘기면 분리한다.
- `next.config.ts`의 `cacheComponents`와 `partialPrefetching`을 끄지 않는다.
- 이 저장소는 모노레포가 아니다. `pnpm-workspace.yaml`은 `allowBuilds`만 유지한다.

Do:

- App Router만 사용한다. 서버 로직은 `app` 아래 Route Handler로 작성한다.
- UI는 shadcn/ui `base-nova`로 추가한다. 작업 규칙은 `components/AGENTS.md`에 있다.
- 아이콘은 `lucide-react`만 사용한다.
- 상태가 한 화면을 벗어나기 전에는 React state와 로컬 훅만 사용한다.
- 채팅 스트리밍을 구현할 때는 SSE와 `AbortController` 취소를 포함한다.
- 외부 API 오류 401, 403, 429, 5xx는 짧은 공통 메시지와 재시도로 보여 준다.
- 요청된 범위만 구현한다.

Don't:

- Pages Router로 옮기거나 `src/`로 구조를 바꾸지 않는다.
- Radix 패키지로 shadcn 기반을 갈아끼우지 않는다.
- 요청 없이 전역 상태 라이브러리, 테스트 러너, 포매터, DB를 도입하지 않는다.

## Project Context

MCP 호스트이자 클라이언트인 AI 채팅 앱이다. MVP는 이메일 로그인, 사용자별 채팅방, 모델과 MCP 서버 선택, 채팅 타임라인이다. 가입 뒤 메일을 확인하고, 비밀번호로 로그인한 뒤에만 채팅과 인스펙터를 연다.

Tech stack: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, shadcn/ui base-nova (`@base-ui/react`), Lucide, pnpm. LLM 기본 제공자는 Gemini이며 다른 제공자는 서버 어댑터로만 추가한다.

## Standards & References

- TypeScript `strict`. import 별칭 `@/*`는 저장소 루트다.
- App Router 파일명은 Next.js 규약(`page.tsx`, `layout.tsx`, `route.ts`)을 따른다. shadcn 파일명은 CLI가 만든 kebab-case를 유지한다.
- 커밋은 사용자가 요청할 때만 만든다. 메시지는 Conventional Commits(`feat`, `fix`, `chore`) 한 줄로, 이유를 적는다.
- 배포 대상은 Vercel이다. SSE가 끊기면 해당 Route Handler의 런타임을 Node로 유지한다.
- 설치 안내와 프레임워크 소개는 `README.md`에 있다. 이 파일은 에이전트 제약만 담는다.
- Maintenance: 스크립트, shadcn style, 저장 방식, Cache Components 설정이 이 문서와 어긋나면 같은 변경에서 이 파일을 고친다.

## Context Map

- **[App Router와 채팅 서버 로직](./app/AGENTS.md)** — 페이지, 레이아웃, Route Handler, 스트리밍, Supabase 세션을 수정할 때.
- **[shadcn/ui 프리미티브](./components/AGENTS.md)** — 컴포넌트 추가, 변형, 토큰, 아이콘 작업을 할 때.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
