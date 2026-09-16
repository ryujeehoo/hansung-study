import { Vod } from '@/types';
import { extractEndDate, hasDeadlinePassed, parseDate } from './dateUtils';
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
 * 마감이 이미 지난 영상은 지금 들어도 출석으로 바뀌지 않으므로 제외한다.
 * 반대로 기간이 아직 시작되지 않은(미리 공개된) 다음 주차는 예습용으로 포함한다.
 * 기간 표기가 없는 상시 열람 영상도 포함한다.
 * 마감이 급한 순으로 정렬해 놓치기 쉬운 영상부터 재생한다.
 */
export function selectPlayerQueue(vods: Vod[], hiddenUrls: Set<string>): Vod[] {
  return vods
    .filter((vod) => !hiddenUrls.has(vod.url) && !isAttended(vod.isAttendance) && !hasDeadlinePassed(vod.range))
    .sort(byDeadline);
}
