import { describe, it, expect } from 'vitest';
import { SessionExpiredError, isLoginRedirect, isLoginDocument, isSessionExpiredError } from '@/lib/sessionExpired';

function doc(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('isLoginRedirect', () => {
  it('로그인 페이지로 리다이렉트되면 만료로 본다', () => {
    expect(isLoginRedirect({ redirected: true, url: 'https://learn.hansung.ac.kr/login/index.php' })).toBe(true);
  });

  it('/login.php 형태도 만료로 본다', () => {
    expect(isLoginRedirect({ redirected: true, url: 'https://learn.hansung.ac.kr/login.php' })).toBe(true);
  });

  it('리다이렉트가 없으면 만료가 아니다', () => {
    expect(isLoginRedirect({ redirected: false, url: 'https://learn.hansung.ac.kr/login/index.php' })).toBe(false);
  });

  it('리다이렉트됐어도 로그인 경로가 아니면 만료가 아니다', () => {
    expect(isLoginRedirect({ redirected: true, url: 'https://learn.hansung.ac.kr/course/view.php?id=1' })).toBe(false);
  });

  it('쿼리스트링에 login이 들어있을 뿐이면 만료가 아니다', () => {
    expect(isLoginRedirect({ redirected: true, url: 'https://learn.hansung.ac.kr/course/view.php?from=login' })).toBe(
      false
    );
  });

  it('URL 파싱이 불가능하면 만료가 아니다', () => {
    expect(isLoginRedirect({ redirected: true, url: 'not a url' })).toBe(false);
  });
});

describe('isLoginDocument', () => {
  it('로그인 폼(action=로그인 경로 + password 입력)이면 만료로 본다', () => {
    const html = `
      <form action="https://learn.hansung.ac.kr/login/index.php" method="post">
        <input type="text" name="username" />
        <input type="password" name="password" />
      </form>`;
    expect(isLoginDocument(doc(html))).toBe(true);
  });

  it('상대 경로 action도 만료로 본다', () => {
    const html = `<form action="/login/index.php"><input type="password" /></form>`;
    expect(isLoginDocument(doc(html))).toBe(true);
  });

  // ── 오탐 방지: 아래는 전부 "만료 아님"이어야 한다 ────────────────────

  it('강의 페이지의 검색 폼은 만료가 아니다', () => {
    const html = `<form action="/course/search.php"><input type="text" name="q" /></form>`;
    expect(isLoginDocument(doc(html))).toBe(false);
  });

  it('password 입력이 없는 로그인 링크 폼은 만료가 아니다', () => {
    const html = `<form action="/login/index.php"><input type="text" name="username" /></form>`;
    expect(isLoginDocument(doc(html))).toBe(false);
  });

  it('로그인 경로가 아닌 곳의 password 입력은 만료가 아니다', () => {
    const html = `<form action="/user/editadvanced.php"><input type="password" name="newpassword" /></form>`;
    expect(isLoginDocument(doc(html))).toBe(false);
  });

  it('출석부 페이지처럼 폼이 없으면 만료가 아니다', () => {
    const html = `<table class="user_progress_table"><tbody><tr><td>1</td></tr></tbody></table>`;
    expect(isLoginDocument(doc(html))).toBe(false);
  });

  it('빈 문서는 만료가 아니다', () => {
    expect(isLoginDocument(doc(''))).toBe(false);
  });
});

describe('isSessionExpiredError', () => {
  it('SessionExpiredError를 직접 받으면 참', () => {
    expect(isSessionExpiredError(new SessionExpiredError('/course/view.php'))).toBe(true);
  });

  it('fetch 모듈이 cause로 감싸도 찾아낸다', () => {
    const wrapped = new Error('VOD 목록 조회 실패', { cause: new SessionExpiredError('/course/view.php') });
    expect(isSessionExpiredError(wrapped)).toBe(true);
  });

  it('두 겹으로 감싸도 찾아낸다', () => {
    const inner = new Error('출석부 조회 실패', { cause: new SessionExpiredError('/report') });
    const outer = new Error('모든 강의 데이터 요청 실패', { cause: inner });
    expect(isSessionExpiredError(outer)).toBe(true);
  });

  it('일반 에러는 거짓', () => {
    expect(isSessionExpiredError(new Error('HTTP 500'))).toBe(false);
  });

  it('cause 체인에 세션 만료가 없으면 거짓', () => {
    expect(isSessionExpiredError(new Error('A', { cause: new Error('B') }))).toBe(false);
  });

  it('에러가 아닌 값도 안전하게 거짓', () => {
    expect(isSessionExpiredError(undefined)).toBe(false);
    expect(isSessionExpiredError('세션 만료')).toBe(false);
  });

  it('cause가 순환해도 무한 루프에 빠지지 않는다', () => {
    const a = new Error('A');
    const b = new Error('B', { cause: a });
    (a as Error & { cause: unknown }).cause = b;
    expect(isSessionExpiredError(a)).toBe(false);
  });
});
