import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { selectPlayerQueue } from '@/lib/playerQueue';
import { Vod } from '@/types';

/** 실제 LMS 데이터 형태(storage의 vod 배열)를 따른 테스트 픽스처 */
function vod(partial: Partial<Vod> & Pick<Vod, 'title' | 'url' | 'week' | 'range'>): Vod {
  return {
    courseId: '48360',
    courseTitle: '설계패턴',
    prof: '유수진',
    subject: `${partial.week}주차`,
    length: ' 30:00',
    isAttendance: 'X',
    weeklyAttendance: 'X',
    ...partial,
  };
}

// 3주차 진행 중인 시점 (3주차 기간: 2026-09-14 ~ 2026-09-20)
const NOW = new Date('2026-09-15T12:00:00');

describe('selectPlayerQueue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const 결석1주차 = vod({
    week: 1,
    title: '1주차 영상(1)',
    url: '/v1',
    range: '2026-08-31 00:00:00 ~ 2026-09-06 23:59:59',
  });
  const 이번주3주차 = vod({
    week: 3,
    title: '3주차 영상(1)',
    url: '/v3',
    range: '2026-09-14 00:00:00 ~ 2026-09-20 23:59:59',
  });
  const 미리공개4주차 = vod({
    week: 4,
    title: '4주차 영상(1)',
    url: '/v4',
    range: '2026-09-21 00:00:00 ~ 2026-09-27 23:59:59',
  });
  const 수강완료2주차 = vod({
    week: 2,
    title: '2주차 영상(1)',
    url: '/v2',
    range: '2026-09-07 00:00:00 ~ 2026-09-13 23:59:59',
    isAttendance: 'O',
    weeklyAttendance: 'O',
  });

  it('마감이 지난 영상은 제외한다 — 지금 들어도 출석이 되지 않는다', () => {
    const result = selectPlayerQueue([결석1주차], new Set());
    expect(result).toEqual([]);
  });

  it('기간이 아직 시작되지 않은(미리 공개된) 다음 주차를 큐에 포함한다', () => {
    const result = selectPlayerQueue([미리공개4주차], new Set());
    expect(result.map((v) => v.url)).toEqual(['/v4']);
  });

  it('이미 출석 인정된 영상은 제외한다', () => {
    const result = selectPlayerQueue([수강완료2주차], new Set());
    expect(result).toEqual([]);
  });

  it('숨긴 영상은 제외한다', () => {
    const result = selectPlayerQueue([결석1주차, 이번주3주차], new Set(['/v1']));
    expect(result.map((v) => v.url)).toEqual(['/v3']);
  });

  it('마감이 급한 순으로 정렬한다 — 이번 주 → 미리 공개된 다음 주', () => {
    const result = selectPlayerQueue([미리공개4주차, 이번주3주차, 수강완료2주차, 결석1주차], new Set());
    expect(result.map((v) => v.url)).toEqual(['/v3', '/v4']);
  });

  it('마감 당일 23:59:59 이전이면 아직 포함한다', () => {
    // NOW = 2026-09-15 12:00, 3주차 마감은 2026-09-20 23:59:59
    expect(selectPlayerQueue([이번주3주차], new Set()).map((v) => v.url)).toEqual(['/v3']);
  });

  it('출석인정 기간이 없는 보충 영상(과제 설명 등)은 제외한다', () => {
    const 보충영상 = vod({ week: 5, title: '프로그래밍과제 제출시 관련 안내', url: '/v5', range: null });
    const result = selectPlayerQueue([보충영상, 이번주3주차], new Set());
    expect(result.map((v) => v.url)).toEqual(['/v3']);
  });

  it('원본 배열을 변형하지 않는다', () => {
    const input = [미리공개4주차, 결석1주차];
    selectPlayerQueue(input, new Set());
    expect(input.map((v) => v.url)).toEqual(['/v4', '/v1']);
  });
});
