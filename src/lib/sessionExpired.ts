/**
 * LMS 세션 만료 판정
 *
 * 세션이 끊기면 LMS는 요청을 로그인 페이지로 돌려보낸다. 이때 HTTP 상태는 200이라
 * fetch는 성공으로 보고, 파서는 "영상이 하나도 없는 페이지"로 읽는다.
 * 결과적으로 오류 없이 빈 목록만 남아 원인을 알 수 없었다.
 */

/** 로그인 경로. `/login/index.php`, `/login.php`, `/login` 모두 매칭 */
const LOGIN_PATH_PATTERN = /\/login(\/|\.php|$)/i;

/** cause 체인 탐색 상한 (순환 참조 방어) */
const MAX_CAUSE_DEPTH = 10;

/** LMS 세션이 끊겨 로그인 페이지가 돌아왔을 때 던진다 */
export class SessionExpiredError extends Error {
  constructor(link: string) {
    super(`LMS 세션 만료 — 로그인 페이지가 반환됨: ${link}`);
    this.name = 'SessionExpiredError';
  }
}

/**
 * 요청이 로그인 페이지로 리다이렉트됐는지
 *
 * 가장 확실한 신호다. 리다이렉트를 따라간 최종 URL이 로그인 경로면 세션이 끊긴 것이다.
 */
export function isLoginRedirect(response: { redirected: boolean; url: string }): boolean {
  if (!response.redirected) return false;
  try {
    return LOGIN_PATH_PATTERN.test(new URL(response.url).pathname);
  } catch {
    return false;
  }
}

/**
 * 받아온 문서가 로그인 페이지인지
 *
 * 리다이렉트 없이 200으로 로그인 폼을 바로 돌려주는 경우를 잡는다.
 * 멀쩡한 페이지를 만료로 오판하면 안 되므로, "action이 로그인 경로인 form 안에
 * password 입력이 있을 때"만 참으로 본다. 강의/출석부 페이지에는 그런 폼이 없다.
 */
export function isLoginDocument(doc: Document): boolean {
  return Array.from(doc.querySelectorAll('form[action]')).some(
    (form) =>
      LOGIN_PATH_PATTERN.test(form.getAttribute('action') ?? '') &&
      form.querySelector('input[type="password"]') !== null
  );
}

/**
 * 에러가 세션 만료에서 비롯됐는지
 *
 * 개별 fetch 모듈이 `new Error('...조회 실패', { cause })`로 감싸므로
 * cause 체인을 따라가며 확인한다.
 */
export function isSessionExpiredError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (current instanceof SessionExpiredError) return true;
    if (!(current instanceof Error)) return false;
    current = current.cause;
  }
  return false;
}
