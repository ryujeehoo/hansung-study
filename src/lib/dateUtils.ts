import i18n from '@/i18n';
import { TimeDifferenceResult } from '@/types';

const MS_PER_MINUTE = 1000 * 60;
const MS_PER_HOUR = MS_PER_MINUTE * 60;
const MS_PER_DAY = MS_PER_HOUR * 24;

const t = (key: string, options?: Record<string, unknown>) => i18n.t(key, { ns: 'common', ...options });

/** 하이픈 구분 날짜 문자열을 Date로 변환 (Safari 호환) */
export function parseDate(str: string): Date {
  return new Date(str.replace(/-/g, '/'));
}

export function isCurrentDateInRange(dateRange: string | null) {
  if (!dateRange || !dateRange.includes(' ~ ')) return false;

  const [startStr, endStr] = dateRange.split(' ~ ');
  if (!startStr || !endStr) return false;

  const startDate = parseDate(startStr);
  const endDate = parseDate(endStr);
  const now = new Date();

  return now >= startDate && now <= endDate;
}

export function isCurrentDateByDate(date: string | null) {
  if (!date || date.length <= 1) return false;
  return new Date() <= new Date(date);
}

/**
 * 출석인정 기간이 이미 끝났는지
 *
 * 기간 표기가 없는 영상(상시 열람)은 마감이 없으므로 false.
 * 기간이 아직 시작되지 않은 영상(미리 공개된 다음 주차)도 false — 지난 것만 참이다.
 */
export function hasDeadlinePassed(range: string | null): boolean {
  const end = extractEndDate(range);
  if (!end) return false;
  return new Date() > parseDate(end);
}

/**
 * 아직 출석을 챙길 수 있는 영상인지
 *
 * 출석인정 기간이 걸려 있고(= 출석 대상) 마감이 남아 있어야 참이다.
 * 기간 표기가 없는 영상은 과제 설명·예제풀이 같은 보충 자료로 출석과 무관하므로 거짓.
 */
export function countsForAttendance(range: string | null): boolean {
  return extractEndDate(range) !== null && !hasDeadlinePassed(range);
}

export function isWithinSevenDays(date: string) {
  const diffDays = (new Date(date).getTime() - Date.now()) / MS_PER_DAY;
  return diffDays <= 7 && diffDays >= 0;
}

export function extractEndDate(range: string | null): string | null {
  if (!range) return null;
  return range.split(' ~ ')[1] ?? null;
}

export function calculateDueDate(dueDate: string | null): TimeDifferenceResult {
  if (!dueDate) {
    return {
      message: t('date.noInfo'),
      status: 'noInfo',
      borderColor: 'border-amber-500',
      borderLeftColor: 'border-l-amber-500',
      textColor: 'text-amber-500',
    };
  }

  const now = new Date();
  const endDate = new Date(dueDate);

  if (isNaN(endDate.getTime())) {
    return {
      message: 'Invalid date format',
      status: 'invalid',
      borderColor: 'gray',
      borderLeftColor: 'gray',
      textColor: 'black',
    };
  }

  if (now >= endDate) {
    return {
      message: t('date.expired'),
      status: 'expired',
      borderColor: 'border-red-950',
      borderLeftColor: 'border-l-red-950',
      textColor: 'text-red-950',
    };
  }

  const timeDiff = endDate.getTime() - now.getTime();
  const days = Math.floor(timeDiff / MS_PER_DAY);

  if (days >= 1) {
    return {
      message: t('date.daysLater', { days }),
      status: 'daysLeft',
      borderColor: 'border-amber-500',
      borderLeftColor: 'border-l-amber-500',
      textColor: 'text-amber-500',
    };
  }

  const hours = Math.floor(timeDiff / MS_PER_HOUR);
  const minutes = Math.floor(timeDiff / MS_PER_MINUTE);
  return {
    message: hours !== 0 ? t('date.hoursLater', { hours }) : t('date.minutesLater', { minutes }),
    status: 'urgent',
    borderColor: 'border-red-700',
    borderLeftColor: 'border-l-red-700',
    textColor: 'text-red-700',
  };
}

export function calculateRemainingTime(endTime: string | null) {
  if (!endTime) return t('date.noInfo');

  const timeDiff = new Date(endTime).getTime() - Date.now();
  const daysLeft = Math.floor(timeDiff / MS_PER_DAY);
  const hoursLeft = Math.floor((timeDiff % MS_PER_DAY) / MS_PER_HOUR);
  const minutesLeft = Math.floor((timeDiff % MS_PER_HOUR) / MS_PER_MINUTE);

  if (daysLeft < 0 || hoursLeft < 0 || minutesLeft < 0) return t('date.expired');

  if (daysLeft > 0) return t('date.remaining', { days: daysLeft, hours: hoursLeft, minutes: minutesLeft });
  if (hoursLeft > 0) return t('date.remainingHoursMinutes', { hours: hoursLeft, minutes: minutesLeft });
  return t('date.remainingMinutes', { minutes: minutesLeft });
}

export function timeAgo(givenTimestamp: number) {
  const diffMs = Date.now() - givenTimestamp;

  const days = Math.floor(diffMs / MS_PER_DAY);
  const hours = Math.floor((diffMs % MS_PER_DAY) / MS_PER_HOUR);
  const minutes = Math.floor((diffMs % MS_PER_HOUR) / MS_PER_MINUTE);

  if (days === 0 && hours === 0 && minutes === 0) return t('date.justNow');
  if (days > 0) return t('date.daysAgo', { days, hours, minutes });
  if (hours > 0) return t('date.hoursAgo', { hours, minutes });
  return t('date.minutesAgo', { minutes });
}
