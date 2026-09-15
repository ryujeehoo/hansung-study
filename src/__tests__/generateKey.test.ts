import { describe, it, expect } from 'vitest';
import { makeVodKey, makeItemKey, makeVodGroupKey } from '@/lib/generateKey';

describe('makeVodKey', () => {
  it('courseId-url-week 형식의 키 생성', () => {
    expect(makeVodKey({ courseId: '123', url: '/mod/vod/view.php?id=9', week: 3 })).toBe(
      '123-/mod/vod/view.php?id=9-3'
    );
  });

  it('빈 문자열도 키 생성', () => {
    expect(makeVodKey({ courseId: '', url: '', week: 0 })).toBe('--0');
  });

  it('제목이 같아도 url이 다르면 다른 키 — 같은 주차 동명 영상이 사라지지 않는다', () => {
    const a = makeVodKey({ courseId: 'c1', url: '/mod/vod/view.php?id=1', week: 3 });
    const b = makeVodKey({ courseId: 'c1', url: '/mod/vod/view.php?id=2', week: 3 });
    expect(a).not.toBe(b);
  });
});

describe('makeItemKey', () => {
  it('courseId-title-dueDate 형식의 키 생성', () => {
    expect(makeItemKey('123', '과제1', '2024-06-15')).toBe('123-과제1-2024-06-15');
  });

  it('빈 값 처리', () => {
    expect(makeItemKey('', '', '')).toBe('--');
  });
});

describe('makeVodGroupKey', () => {
  it('courseId-subject-range 형식의 키 생성', () => {
    expect(makeVodGroupKey('123', '1주차', '2024-01-01 ~ 2024-01-07')).toBe('123-1주차-2024-01-01 ~ 2024-01-07');
  });

  it('range가 null이면 null 포함', () => {
    expect(makeVodGroupKey('123', '1주차', null)).toBe('123-1주차-null');
  });

  it('같은 courseId+subject이지만 다른 range면 다른 키', () => {
    const key1 = makeVodGroupKey('123', '1주차', '2024-01-01 ~ 2024-01-07');
    const key2 = makeVodGroupKey('123', '1주차', '2024-01-08 ~ 2024-01-14');
    expect(key1).not.toBe(key2);
  });

  it('한글/특수문자 포함 키 생성', () => {
    expect(makeVodGroupKey('C-1', '1주차 (보충)', '2024-01-01 ~ 2024-01-07')).toBe(
      'C-1-1주차 (보충)-2024-01-01 ~ 2024-01-07'
    );
  });
});

describe('키 충돌 검증', () => {
  it('makeVodKey - 서로 다른 입력은 다른 키 생성', () => {
    const base = { courseId: 'C1', url: '/v1', week: 1 };
    expect(makeVodKey(base)).not.toBe(makeVodKey({ ...base, week: 2 }));
    expect(makeVodKey(base)).not.toBe(makeVodKey({ ...base, courseId: 'C2' }));
    expect(makeVodKey(base)).not.toBe(makeVodKey({ ...base, url: '/v2' }));
  });

  it('makeItemKey - 서로 다른 입력은 다른 키 생성', () => {
    expect(makeItemKey('C1', '과제', '2024-01')).not.toBe(makeItemKey('C1', '과제', '2024-02'));
  });
});
