import { Vod } from '@/types';
import { extractEndDate, parseDate } from './dateUtils';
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
 * 출석인정 기간으로 거르지 않는다 — 기간이 끝난 주차(결석 처리분)와 기간 전에 미리 공개된
 * 다음 주차도 아직 안 들었다면 큐에 들어가야 한다. LMS가 잠가둔 영상은 fetchVodList가
 * 이미 제외하므로, 여기까지 온 VOD는 전부 지금 열람 가능하다.
 * 마감이 급한 순으로 정렬해 결석 위험이 큰 영상부터 재생한다.
 */
export function selectPlayerQueue(vods: Vod[], hiddenUrls: Set<string>): Vod[] {
  return vods.filter((vod) => !hiddenUrls.has(vod.url) && !isAttended(vod.isAttendance)).sort(byDeadline);
}
