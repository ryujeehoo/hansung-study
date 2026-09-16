import { Vod } from '@/types';
import { countsForAttendance, extractEndDate, parseDate } from './dateUtils';
import { isAttended } from './attendance';

/** 출석인정 마감이 빠른 순. 기간 표기가 없는 영상은 맨 뒤로 보낸다 */
function byDeadline(a: Vod, b: Vod): number {
  const endOf = (vod: Vod) => {
    const end = extractEndDate(vod.range);
    return end ? parseDate(end).getTime() : Number.MAX_SAFE_INTEGER;
  };
  return endOf(a) - endOf(b);
}

/**
 * 자동재생 큐에 넣을 VOD 선별
 *
 * 출석인정 기간이 걸려 있고 아직 마감되지 않은 영상만 넣는다.
 * - 기간 표기가 없는 영상은 과제 설명·예제풀이 같은 보충 자료라 출석과 무관하다
 * - 마감이 지난 영상은 지금 들어도 출석으로 바뀌지 않는다
 * 기간이 아직 시작되지 않은(미리 공개된) 다음 주차는 예습용으로 포함한다.
 * 마감이 급한 순으로 정렬해 놓치기 쉬운 영상부터 재생한다.
 */
export function selectPlayerQueue(vods: Vod[], hiddenUrls: Set<string>): Vod[] {
  return vods
    .filter((vod) => !hiddenUrls.has(vod.url) && !isAttended(vod.isAttendance) && countsForAttendance(vod.range))
    .sort(byDeadline);
}
