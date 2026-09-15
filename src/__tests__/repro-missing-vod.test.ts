/**
 * "해당 주차 / 안 본 영상인데도 가끔 안 뜬다" 재현 테스트
 * 날짜 필터와 무관한 조용한 누락 경로를 재현한다.
 */
import { describe, it, expect } from 'vitest';
import { deduplicateInto } from '@/lib/deduplicateInto';
import { makeVodKey } from '@/lib/generateKey';
import { mergeVodWithAttendance } from '@/lib/transformCourseData';
import { CourseBase, Vod } from '@/types';

const course: CourseBase = { courseId: '48360', courseTitle: '설계패턴', prof: '유수진' };

describe('재현 1: 같은 주차에 제목이 같은 영상이 두 개면 하나가 중복 제거로 사라진다', () => {
  it('교수가 두 영상에 같은 이름을 붙이면 둘 중 하나만 남는다', () => {
    // 실제로 흔한 경우: "3주차 강의" 라는 같은 제목으로 2개 업로드 (url은 다름)
    const vods: Vod[] = [
      {
        ...course,
        week: 3,
        subject: '3주차',
        title: '3주차 강의',
        url: 'https://learn.hansung.ac.kr/mod/vod/view.php?id=1111',
        range: null,
        length: '30:00',
        isAttendance: 'X',
        weeklyAttendance: 'X',
      },
      {
        ...course,
        week: 3,
        subject: '3주차',
        title: '3주차 강의',
        url: 'https://learn.hansung.ac.kr/mod/vod/view.php?id=2222',
        range: null,
        length: '25:00',
        isAttendance: 'X',
        weeklyAttendance: 'X',
      },
    ];

    // useCourseData가 VOD 중복 제거에 쓰는 키 — 서로 다른 영상이면 키도 달라야 한다
    const keys = vods.map((v) => makeVodKey(v));
    expect(new Set(keys).size).toBe(2);

    const collected: Vod[] = [];
    deduplicateInto(collected, vods, new Set<string>(), makeVodKey);
    expect(collected).toHaveLength(2);
  });
});

describe('재현 2: 출석부와 강의목록의 제목 공백이 다르면 출석 정보가 안 붙는다', () => {
  const vodList = [{ week: 3, subject: '3주차', title: '3주차 영상(1)', url: '/v1', range: null, length: '30:00' }];

  it('출석부 제목에 줄바꿈/여러 공백이 섞여도 매칭된다', () => {
    const attendanceList = [{ title: '3주차\n  영상(1)', isAttendance: 'O', weeklyAttendance: 'O', week: 3 }];
    const result = mergeVodWithAttendance(course, vodList, attendanceList);
    expect(result[0].isAttendance).toBe('O');
  });

  it('출석부 제목에 NBSP(&nbsp;)가 섞여도 매칭된다', () => {
    const attendanceList = [{ title: '3주차 영상(1)', isAttendance: 'O', weeklyAttendance: 'O', week: 3 }];
    const result = mergeVodWithAttendance(course, vodList, attendanceList);
    expect(result[0].isAttendance).toBe('O');
  });

  it('출석부 제목에 제로폭 문자가 섞여도 매칭된다', () => {
    const attendanceList = [{ title: '3주차 영상(1)​', isAttendance: 'O', weeklyAttendance: 'O', week: 3 }];
    const result = mergeVodWithAttendance(course, vodList, attendanceList);
    expect(result[0].isAttendance).toBe('O');
  });
});
