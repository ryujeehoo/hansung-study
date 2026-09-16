import { Vod, CourseBase } from '@/types';
import { normalizeTitle } from './stringUtils';
import { logger } from './logger';

/**
 * VOD 데이터와 출석 데이터를 title+week 기준으로 조인 (날짜 필터 없이 전체 반환)
 * 출석 데이터가 없는 VOD는 미수강(X)으로 간주해 누락시키지 않는다
 */
export function mergeVodWithAttendance(
  course: CourseBase,
  vodList: { week: number; subject: string; title: string; url: string; range: string | null; length: string }[],
  attendanceList: {
    title: string;
    isAttendance: string;
    weeklyAttendance: string;
    week: number;
    requiredTime?: string;
    watchedTime?: string;
  }[]
): Vod[] {
  const attendanceByKey = new Map<string, (typeof attendanceList)[number]>();
  for (const att of attendanceList) {
    attendanceByKey.set(`${normalizeTitle(att.title)}-${att.week}`, att);
  }

  const results: Vod[] = [];
  const unmatched: string[] = [];
  for (const vod of vodList) {
    // 출석부에 아직 행이 없는 영상(기간 전에 미리 공개된 주차 등)도 미수강으로 포함한다
    const attendance = attendanceByKey.get(`${normalizeTitle(vod.title)}-${vod.week}`);
    // 출석인정 기간이 있는데 출석부 행을 못 찾았다면 제목/주차가 어긋난 것이다.
    // 어디가 다른지 로그로 남겨야 진단할 수 있다 (증상만으로는 알 수 없다)
    if (!attendance && vod.range) unmatched.push(`${vod.week}주차|${vod.title}`);
    results.push({
      ...course,
      ...vod,
      isAttendance: attendance?.isAttendance ?? 'X',
      weeklyAttendance: attendance?.weeklyAttendance ?? 'X',
      requiredTime: attendance?.requiredTime,
      watchedTime: attendance?.watchedTime,
    });
  }

  if (unmatched.length > 0) {
    logger.course.warn(`[${course.courseId}] 출석부 매칭 실패 ${unmatched.length}건`, {
      강의목록: unmatched,
      출석부: attendanceList.map((a) => `${a.week}주차|${a.title}`),
    });
  }

  return results;
}

/**
 * 마감일 기반 항목(과제/퀴즈)에 course 정보를 병합 (날짜 필터 없이 전체 반환)
 */
export function mergeDueDateItems<T extends { title: string; dueDate: string | null }>(
  course: CourseBase,
  items: T[]
): (CourseBase & T)[] {
  return items.map((item) => ({ ...course, ...item }));
}
