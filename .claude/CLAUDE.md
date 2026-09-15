# Claude Code 팀 지침 (돋부기 개인용 포크)

> 프로젝트 개요·아키텍처·빌드는 **루트 `CLAUDE.md`** 참조. 이 문서는 작업 방식만 다룬다.

## 이 저장소의 성격

혼자 쓰는 비공개 포크다. 상류(hs-shell/dotbugi)의 이슈-먼저 정책, PR 리뷰, release-please 릴리즈
파이프라인은 **여기에 없다.** main에 바로 작업하지 말고 브랜치를 쓰되, PR 없이 머지해도 된다.

## 작업 원칙

- 작업은 최대한 작은 단위로 나눈다.
- 고치기 전에 **재현하는 실패 테스트부터** 쓴다 (`/repro-test`).
- 수정 범위는 요청한 것에 한정한다. 인접 코드를 "개선"하지 않는다.

## 사용 가능한 스킬

- `/repro-test` — 버그를 고치기 전 재현하는 실패 테스트(vitest) 작성
- `/quality-review` — 보안·안정성·성능 관점 점검
- `/refactor` — 컨벤션에 맞춰 정리
- `/compound` — 반복된 실수를 규칙으로 축적

## 브랜치 & 커밋

- 브랜치 네이밍: `<type>/<short-description>` (예: `fix/vod-range-filter`).
- 커밋 메시지: **Conventional Commits** — `commitlint.config.js`가 husky `commit-msg` 훅에서 검사한다.
  허용 타입: `feat`/`fix`/`docs`/`refactor`/`perf`/`test`/`chore`/`ci`/`style`/`build`/`revert`.
- **`dist/`는 커밋 대상이다.** 소스를 고쳤으면 `npm run build` 결과도 같은 커밋에 넣는다.
  안 그러면 클론한 기기에서 옛 빌드가 설치된다.

## 커밋 전 검증

```bash
npx prettier --check .
npm run lint
npm run build
npm test
```

## 코드 컨벤션

- 주석 언어: 한국어.
- 1 파일 = 1 책임. 섹션 구분자 대신 파일 분리 우선.
- 복잡한 로직엔 "왜(why)" 주석.
- 언어별 상세 규칙: `.claude/rules/` (경로 스코프 — 해당 파일 작업 시 자동 로드).

## 문서 구조

```text
README.md            # 설치 방법 (비개발자용, 한국어)
CLAUDE.md            # (루트) 프로젝트 개요·아키텍처·VOD 누락 지점 표 — 핵심 참조
.claude/
  CLAUDE.md          # 작업 방식 (이 문서)
  rules/             # 경로별 스코프 컨벤션 (common, typescript)
  skills/            # Claude Code 커스텀 스킬
```

## 행동 지침

LLM 코딩 실수를 줄이는 행동 지침은 **루트 `CLAUDE.md` 상단**에 정의돼 있다
(Think Before Coding / Simplicity First / Surgical Changes / Goal-Driven Execution). 그것을 따른다.
