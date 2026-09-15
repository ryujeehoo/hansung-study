import { Vod, CourseBase } from '@/types';
import { normalizeTitle } from './stringUtils';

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
  for (const vod of vodList) {
    // 출석부에 아직 행이 없는 영상(기간 전에 미리 공개된 주차 등)도 미수강으로 포함한다
    const attendance = attendanceByKey.get(`${normalizeTitle(vod.title)}-${vod.week}`);
    results.push({
      ...course,
      ...vod,
      isAttendance: attendance?.isAttendance ?? 'X',
      weeklyAttendance: attendance?.weeklyAttendance ?? 'X',
      requiredTime: attendance?.requiredTime,
      watchedTime: attendance?.watchedTime,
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
