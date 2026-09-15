import i18n from '@/i18n';

export function removeSquareBrackets(str: string) {
  return str.replace(/\[[^\]]*\]/g, '');
}

export function formatDateString(input: string | null) {
  if (!input) return i18n.t('date.noDeadline', { ns: 'common' });
  const regex = /(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}):\d{2} ~ (\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}):\d{2}/;

  return input.replace(
    regex,
    (_, y1, m1, d1, t1, y2, m2, d2, t2) => `${y1.slice(2)}.${m1}.${d1} ${t1} ~ ${y2.slice(2)}.${m2}.${d2} ${t2}`
  );
}

/**
 * 조인 키용 제목 정규화
 *
 * 같은 영상이라도 강의 목록(`.instancename`)과 온라인 출석부(`<td>`)에서
 * 공백·줄바꿈·NBSP·제로폭 문자가 다르게 들어온다. 이대로 문자열 비교를 하면
 * 출석 정보가 안 붙어 이미 본 영상이 미수강으로 표시된다.
 */
export function normalizeTitle(raw: string): string {
  return raw.replace(/[\s\u00a0\u200b-\u200d\ufeff]+/g, ' ').trim();
}
