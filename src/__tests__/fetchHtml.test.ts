import { describe, it, expect, afterEach, vi } from 'vitest';
import { fetchHtml, getText, getHref } from '@/lib/fetchHtml';
import { SessionExpiredError, isSessionExpiredError } from '@/lib/sessionExpired';

function el(html: string): Element {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

describe('getText', () => {
  it('셀렉터로 텍스트 추출', () => {
    const parent = el('<span class="name">Hello</span>');
    expect(getText(parent, '.name')).toBe('Hello');
  });

  it('텍스트 앞뒤 공백 trim', () => {
    const parent = el('<span class="name">  Hello  </span>');
    expect(getText(parent, '.name')).toBe('Hello');
  });

  it('셀렉터가 매칭 안 되면 null', () => {
    const parent = el('<span>Hello</span>');
    expect(getText(parent, '.missing')).toBeNull();
  });

  it('빈 텍스트 요소는 falsy이므로 null', () => {
    const parent = el('<span class="name"></span>');
    expect(getText(parent, '.name')).toBeNull();
  });

  it('공백만 있는 텍스트는 trim 후 빈 문자열 → null', () => {
    const parent = el('<span class="name">   </span>');
    expect(getText(parent, '.name')).toBeNull();
  });

  it('중첩 요소의 텍스트도 포함', () => {
    const parent = el('<div class="wrap"><b>Bold</b> text</div>');
    expect(getText(parent, '.wrap')).toBe('Bold text');
  });

  it('여러 매칭 시 첫 번째 요소만 반환', () => {
    const parent = el('<span class="item">First</span><span class="item">Second</span>');
    expect(getText(parent, '.item')).toBe('First');
  });
});

describe('getHref', () => {
  it('a 태그의 href 추출', () => {
    const parent = el('<a class="link" href="https://example.com">Link</a>');
    const result = getHref(parent, '.link');
    expect(result).toContain('example.com');
  });

  it('셀렉터가 매칭 안 되면 null', () => {
    const parent = el('<span>No link</span>');
    expect(getHref(parent, 'a')).toBeNull();
  });

  it('href가 없는 a 태그는 빈 문자열 → falsy → null', () => {
    const parent = el('<a class="link">No href</a>');
    expect(getHref(parent, '.link')).toBeNull();
  });

  it('a가 아닌 요소에 href가 없으면 null', () => {
    const parent = el('<div class="link">Not a link</div>');
    expect(getHref(parent, '.link')).toBeNull();
  });

  it('상대 경로도 추출 (jsdom이 절대 경로로 변환할 수 있음)', () => {
    const parent = el('<a class="link" href="/path/to/page">Link</a>');
    const result = getHref(parent, '.link');
    expect(result).toBeTruthy();
    expect(result).toContain('/path/to/page');
  });
});

// ── 세션 만료 감지 ──────────────────────────────────────────────────

describe('fetchHtml 세션 만료 감지', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  /** fetch 응답 흉내 — redirected/url/body만 쓰므로 최소 형태로 충분하다 */
  function mockFetch(init: { redirected?: boolean; url?: string; status?: number; body?: string }) {
    const fn = vi.fn().mockResolvedValue({
      ok: (init.status ?? 200) < 400,
      status: init.status ?? 200,
      redirected: init.redirected ?? false,
      url: init.url ?? 'https://learn.hansung.ac.kr/course/view.php?id=1',
      text: async () => init.body ?? '<html><body><div>정상 페이지</div></body></html>',
    });
    globalThis.fetch = fn as unknown as typeof globalThis.fetch;
    return fn;
  }

  it('로그인 페이지로 리다이렉트되면 SessionExpiredError를 던진다', async () => {
    mockFetch({ redirected: true, url: 'https://learn.hansung.ac.kr/login/index.php' });
    await expect(fetchHtml('https://learn.hansung.ac.kr/course/view.php?id=1')).rejects.toBeInstanceOf(
      SessionExpiredError
    );
  });

  it('리다이렉트 없이 로그인 폼이 오면 SessionExpiredError를 던진다', async () => {
    mockFetch({
      body: '<html><body><form action="/login/index.php"><input type="password" /></form></body></html>',
    });
    await expect(fetchHtml('https://learn.hansung.ac.kr/course/view.php?id=1')).rejects.toBeInstanceOf(
      SessionExpiredError
    );
  });

  it('세션 만료는 재시도하지 않는다 — fetch는 1회만 호출된다', async () => {
    const fn = mockFetch({ redirected: true, url: 'https://learn.hansung.ac.kr/login/index.php' });
    await expect(fetchHtml('https://learn.hansung.ac.kr/course/view.php?id=1')).rejects.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('정상 페이지는 만료로 오판하지 않고 Document를 반환한다', async () => {
    mockFetch({ body: '<html><body><div class="ok">강의 목록</div></body></html>' });
    const doc = await fetchHtml('https://learn.hansung.ac.kr/course/view.php?id=1');
    expect(doc.querySelector('.ok')?.textContent).toBe('강의 목록');
  });

  it('세션 만료 에러는 fetch 모듈이 cause로 감싸도 추적된다', async () => {
    mockFetch({ redirected: true, url: 'https://learn.hansung.ac.kr/login/index.php' });
    const raw = await fetchHtml('https://learn.hansung.ac.kr/course/view.php?id=1').catch((e) => e);
    // fetchVodList 등이 실제로 하는 래핑을 재현
    const wrapped = new Error('VOD 목록 조회 실패', { cause: raw });
    expect(isSessionExpiredError(wrapped)).toBe(true);
  });
});
