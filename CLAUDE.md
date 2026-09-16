# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

# Project-specific guidance: 돋부기 (개인용 포크)

## 이 저장소는 무엇인가

[hs-shell/dotbugi](https://github.com/hs-shell/dotbugi)를 개인용으로 포크한 크롬 확장(Manifest V3)이다.
한성대 LMS(`https://learn.hansung.ac.kr/`)의 VOD·과제·퀴즈를 한 화면에 모아 보여준다.

원본과 다른 점:

- **미리 공개된 다음 주차를 표시·재생한다.** 원본은 `isCurrentDateInRange`로 "지금 기간 안"만
  남겨서, 기간이 아직 시작되지 않은 주차가 통째로 사라졌다. 이제 `hasDeadlinePassed`로
  **마감이 지난 것만** 거른다 — 마감 전(진행 중·미리 공개)과 기간 표기가 없는 상시 열람 영상은 보인다.
  저장소에는 마감 지난 것도 전부 남기고 화면에서만 거른다.
- **구글 캘린더 연동 없음.** `identity` 권한과 OAuth 설정을 제거했다.
- **CI/릴리스 워크플로 없음.** 웹스토어 배포·디스코드 알림·release-please를 쓰지 않는다.
- **`dist/`를 커밋한다.** Node 없이 바로 압축해제 로드할 수 있도록.

## 빌드 & 개발 명령어

```bash
npm run dev       # Vite 개발 서버
npm run build     # 타입 체크 + 프로덕션 빌드 (dist/ 생성)
npm run lint      # ESLint
npm run test      # Vitest
npm run format    # Prettier write
```

확장 테스트는 `dist/`를 `chrome://extensions`에서 압축해제 로드.

## 아키텍처

**진입점 두 개:**

1. **Content Script** (`src/popover/index.tsx`) — LMS 페이지에 대시보드·플레이어·과목 토글·
   과목 상태 배지를 Shadow DOM으로 주입한다.
2. **Background Service Worker** (`src/background.ts`) — 툴바 아이콘 클릭 시 LMS를 연다.

**데이터 흐름:** LMS에 API가 없어 DOMParser로 HTML을 스크래핑한다.
`src/lib/fetchCourseData.ts`가 오케스트레이션하고 개별 모듈
(`fetchVodAttendance.ts`, `fetchVodList.ts`, `fetchVodProgress.ts`, `fetchAssign.ts`, `fetchQuiz.ts`)이
각 페이지를 담당한다. 결과는 chrome storage에 캐시되며 TTL은 `src/lib/cache.ts`에 있다.
메인 훅은 `src/hooks/useCourseData.tsx`.

**VOD가 화면에 닿기까지 — 누락이 생길 수 있는 지점:**

| 단계        | 파일                     | 무엇을 거르나 / 어떻게 사라졌었나                                                                  |
| ----------- | ------------------------ | -------------------------------------------------------------------------------------------------- |
| 세션 만료   | `sessionExpired.ts`      | 로그인 페이지가 돌아오면 `SessionExpiredError`. 빈 결과로 화면을 덮어쓰지 않고 재로그인을 안내한다 |
| 수집        | `fetchVodList.ts`        | LMS가 잠근 활동(`.dimmed`)만 제외. 기간 표기가 없어도 포함한다                                     |
| 조인        | `transformCourseData.ts` | 제목을 `normalizeTitle`로 정규화해 맞춘다. 출석부에 행이 없어도 미수강(`X`)으로 남긴다             |
| 중복 제거   | `generateKey.ts`         | 키는 제목이 아니라 **url** 기준. 제목으로 잡으면 같은 주차 동명 영상이 사라진다                    |
| 과목별 실패 | `useCourseData.tsx`      | `Promise.allSettled` — 한 과목이 실패해도 나머지는 살리고, 실패한 과목은 직전 데이터를 유지한다    |
| 대시보드    | `useCourseData.tsx`      | 날짜로 거르지 않는다 (과제/퀴즈만 마감일 필터 적용)                                                |
| 재생 큐     | `lib/playerQueue.ts`     | 숨긴 항목과 이미 출석 인정된 항목만 제외                                                           |

**"영상이 안 뜬다"는 제보는 이 표의 위에서부터 순서대로 의심한다.**

**핵심 패턴:**

- content script UI는 Shadow DOM으로 격리 (`src/popover/lib/ShadowRootContext.tsx`)
- 중복 제거는 키 생성기 경유 (`makeVodKey`, `makeItemKey`, `makeVodGroupKey`)
- LMS 파싱 키워드는 `src/lib/lmsKeywords.ts` 한 곳에 모은다 (LMS 언어 설정 대응)
- 경로 별칭 `@/` → `./src`

**스택:** React 18 + TypeScript + Vite + @crxjs/vite-plugin, shadcn/ui(Radix) + Tailwind CSS v4, motion.

## 확장 매니페스트

`manifest.config.ts`에서 정의한다(`manifest.json` 아님). 권한은 `storage` 하나,
host_permissions는 `https://learn.hansung.ac.kr/*` 뿐이다. 권한을 늘리기 전에 정말 필요한지 따져본다.
