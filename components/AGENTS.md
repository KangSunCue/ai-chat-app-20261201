# UI primitives

## Module Context

`components`는 shadcn CLI가 설치한 디자인 시스템 소스다. 화면 조립은 `app`에서 한다. 프리미티브에 제품 기능, 데이터 요청, 저장 로직을 넣지 않는다.

## Tech Stack & Constraints

- style은 `base-nova`, base color는 `neutral`이다. RSC와 CSS 변수는 켜져 있다. 설정은 루트 `components.json`이다.
- 프리미티브 기반은 `@base-ui/react`다. `@radix-ui/*`를 추가하지 않는다.
- 아이콘은 `lucide-react`만 사용한다.
- 클래스 조합은 `cn` 패키지다. `import { cn } from "cn"`을 사용한다. `lib/utils.ts`는 re-export이며, clsx나 tailwind-merge 래퍼를 새로 만들지 않는다.
- 테마 CSS는 `app/globals.css`다. 다크 모드는 `.dark` 클래스다. `prefers-color-scheme`으로 토큰을 덮지 않는다.

## Implementation Patterns

- 새 프리미티브는 저장소 루트에서 `pnpm dlx shadcn@latest add <component>`로 추가한다. 레지스트리에 있는 컴포넌트를 손으로 다시 작성하지 않는다.
- 생성된 파일명은 kebab-case로 두고 `@/components/ui/<name>`으로 import한다.
- 변형은 파일에 있는 `cva` variant를 확장한다. 호출부에서 임의 클래스 문자열로 프리미티브를 다시 꾸미지 않는다.
- 색, 반경, 보더는 `bg-primary`, `text-muted-foreground`, `border-border`, `ring-ring` 같은 테마 토큰을 사용한다.
- 아이콘은 `lucide-react` named import를 쓴다. 크기 클래스가 없으면 버튼의 기본 svg 크기 규칙을 유지한다.

## Testing Strategy

컴포넌트 테스트 스크립트는 없다. 프리미티브를 쓰는 화면에서 키보드 포커스와 비활성 상태를 확인한다.

## Local Golden Rules

- `components.json`의 style, aliases, css 경로, iconLibrary를 요청 없이 바꾸지 않는다.
- 프리미티브 파일에 fetch, localStorage, LLM 호출을 넣지 않는다.
- `app/globals.css`의 `shadcn/tailwind.css`와 `tw-animate-css` import를 제거하지 않는다.
- RTL은 꺼져 있다. `rtl`을 켜거나 `dir` 처리를 추가하지 않는다.
