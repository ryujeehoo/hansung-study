import { useState, useEffect, useCallback, useRef } from 'react';
import { Vod, Assign, Quiz, CourseBase } from '@/types';
import { loadDataFromStorage, saveDataToStorage } from '@/lib/storage';
import { scrapeCourseData } from '@/lib/fetchCourseData';
import { countsForAttendance, isCurrentDateByDate } from '@/lib/utils';
import { makeItemKey, makeVodKey } from '@/lib/generateKey';
import { mergeVodWithAttendance, mergeDueDateItems } from '@/lib/transformCourseData';
import { deduplicateInto } from '@/lib/deduplicateInto';
import { loadMockData } from '@/mocks/loadMockData';
import { logger } from '@/lib/logger';
import { isSessionExpiredError } from '@/lib/sessionExpired';
import {
  REFRESH_INTERVAL_MS,
  CACHE_TTL_MINUTES,
  CACHE_TTL_MS,
  getLastRequestTime,
  setLastRequestTime,
  clearLastRequestTime,
} from '@/lib/cache';

const skipDateFilter = !!import.meta.env.VITE_MOCK_SKIP_DATE_FILTER;

/**
 * 대시보드에 보여줄 VOD 선별
 *
 * 출석을 아직 챙길 수 있는 영상만 남긴다 — 마감이 지난 주차와 출석인정 기간이 아예 없는
 * 보충 영상(과제 설명·예제풀이 등)은 숨긴다. 미리 공개된 다음 주차는 예습용으로 보여준다.
 * 저장소에는 전부 남기고 화면에서만 거른다 — 나중에 규칙이 바뀌어도 다시 긁을 필요가 없다.
 */
function filterVodsForDisplay(vods: Vod[]): Vod[] {
  return skipDateFilter ? vods : vods.filter((v) => countsForAttendance(v.range));
}

function filterItemsForDisplay<T extends { dueDate: string | null }>(items: T[]): T[] {
  return skipDateFilter ? items : items.filter((item) => item.dueDate === null || isCurrentDateByDate(item.dueDate));
}

export function useCourseData(courses: CourseBase[]) {
  const [vods, setVods] = useState<Vod[]>([]);
  const [assigns, setAssigns] = useState<Assign[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const quizzesRef = useRef(quizzes);
  quizzesRef.current = quizzes;
  const [refreshTime, setRefreshTime] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [remainingTime, setRemainingTime] = useState(0);
  const [isError, setIsError] = useState(false);
  const [isSessionExpired, setIsSessionExpired] = useState(false);
  const [pendingCourseIds, setPendingCourseIds] = useState<Set<string>>(new Set());

  const useMockData = import.meta.env.VITE_MOCK && !import.meta.env.VITE_MOCK_COURSES;

  const applyMock = useCallback(async () => {
    const mock = await loadMockData();
    setVods(mock.vods);
    setAssigns(mock.assigns);
    setQuizzes(mock.quizzes);
  }, []);

  useEffect(() => {
    if (!useMockData) return;
    let cancelled = false;
    applyMock().then(() => {
      if (cancelled) return;
      setRefreshTime(new Date().toLocaleTimeString());
      setRemainingTime(5);
    });
    return () => {
      cancelled = true;
    };
  }, [applyMock, useMockData]);

  const refreshCourseData = useCallback(async () => {
    if (useMockData) {
      await applyMock();
      setRefreshTime(new Date().toLocaleTimeString());
      setRemainingTime(0);
      setIsPending(false);
      return;
    }

    try {
      setIsError(false);
      setIsSessionExpired(false);
      setIsPending(true);
      const fetchedAt = Date.now();

      const vods: Vod[] = [];
      const assigns: Assign[] = [];
      const quizzes: Quiz[] = [];
      const seenVods = new Set<string>();
      const seenAssigns = new Set<string>();
      const seenQuizzes = new Set<string>();

      // 현재 상태의 퀴즈 데이터를 courseId별로 그룹핑 (마감된 퀴즈 캐시용)
      const cachedQuizMap = new Map<string, Quiz[]>();
      for (const q of quizzesRef.current) {
        const arr = cachedQuizMap.get(q.courseId) ?? [];
        arr.push(q);
        cachedQuizMap.set(q.courseId, arr);
      }

      // allSettled: 과목 하나가 통째로 실패해도 나머지 과목의 데이터는 살린다.
      // Promise.all이면 한 과목의 네트워크 실패가 새로고침 전체를 무효로 만들어
      // 멀쩡한 과목의 영상까지 화면에서 사라졌다.
      const settledCourses = await Promise.allSettled(
        courses.map(async (course) => {
          const scraped = await scrapeCourseData(
            course.courseId,
            cachedQuizMap.get(course.courseId),
            course.isCommunity
          );

          deduplicateInto(
            vods,
            mergeVodWithAttendance(course, scraped.vodDataArray, scraped.vodAttendanceArray),
            seenVods,
            makeVodKey
          );
          deduplicateInto(assigns, mergeDueDateItems(course, scraped.assignDataArray), seenAssigns, (a) =>
            makeItemKey(a.courseId, a.title, a.dueDate ?? '')
          );
          deduplicateInto(quizzes, mergeDueDateItems(course, scraped.quizDataArray), seenQuizzes, (q) =>
            makeItemKey(q.courseId, q.title, q.dueDate ?? '')
          );
          return course.courseId;
        })
      );

      const failedCourseIds = new Set<string>();
      settledCourses.forEach((result, i) => {
        if (result.status === 'rejected') {
          failedCourseIds.add(courses[i].courseId);
          logger.course.warn(`[${courses[i].courseId}] 강의 데이터 수집 실패`, result.reason);
        }
      });

      // 세션이 끊기면 전 과목이 같이 실패한다. 캐시된 데이터는 그대로 두고 재로그인을 안내한다
      if (settledCourses.some((r) => r.status === 'rejected' && isSessionExpiredError(r.reason))) {
        setIsSessionExpired(true);
        return;
      }

      // 전 과목이 실패했을 때만 에러로 처리한다
      if (courses.length > 0 && failedCourseIds.size === courses.length) {
        throw new Error('모든 과목의 강의 데이터 수집 실패');
      }

      // 실패한 과목은 이번 새로고침 결과가 없으므로, 덮어쓰지 말고 직전 데이터를 남긴다.
      // 그러지 않으면 일시적인 실패 한 번에 그 과목 영상이 통째로 사라진다.
      const keepStale = <T extends { courseId: string }>(stored: T[] | null, fresh: T[]): T[] => [
        ...(stored ?? []).filter((item) => failedCourseIds.has(item.courseId)),
        ...fresh,
      ];

      // Storage: 전체 데이터 저장 (강의 페이지 등에서 사용)
      loadDataFromStorage<Vod[]>('vod', (stored) => saveDataToStorage('vod', keepStale(stored, vods)));
      loadDataFromStorage<Assign[]>('assign', (stored) => saveDataToStorage('assign', keepStale(stored, assigns)));
      loadDataFromStorage<Quiz[]>('quiz', (stored) => saveDataToStorage('quiz', keepStale(stored, quizzes)));

      // State: 성공한 과목만 갈아끼운다 (실패한 과목과 addCourseData로 추가된 과목은 보존)
      const succeededCourseIds = new Set(courses.map((c) => c.courseId).filter((id) => !failedCourseIds.has(id)));
      setVods((prev) => {
        const kept = prev.filter((v) => !succeededCourseIds.has(v.courseId));
        return [...kept, ...filterVodsForDisplay(vods)];
      });
      setAssigns((prev) => {
        const kept = prev.filter((a) => !succeededCourseIds.has(a.courseId));
        return [...kept, ...filterItemsForDisplay(assigns)];
      });
      setQuizzes((prev) => {
        const kept = prev.filter((q) => !succeededCourseIds.has(q.courseId));
        return [...kept, ...filterItemsForDisplay(quizzes)];
      });

      setRefreshTime(new Date(fetchedAt).toLocaleTimeString());
      setRemainingTime(0);
      setLastRequestTime(fetchedAt);
      saveDataToStorage('lastRequestTime', fetchedAt.toString());
    } catch (error) {
      logger.course.error('강의 데이터 새로고침 실패:', error);
      clearLastRequestTime();
      setIsError(true);
    } finally {
      setIsPending(false);
    }
  }, [courses, applyMock, useMockData]);

  const addCourseData = useCallback(async (course: CourseBase) => {
    setPendingCourseIds((prev) => new Set(prev).add(course.courseId));
    try {
      const scraped = await scrapeCourseData(course.courseId, undefined, course.isCommunity);

      const newVods = mergeVodWithAttendance(course, scraped.vodDataArray, scraped.vodAttendanceArray);
      const newAssigns = mergeDueDateItems(course, scraped.assignDataArray);
      const newQuizzes = mergeDueDateItems(course, scraped.quizDataArray);

      // Storage: 전체 데이터 저장
      loadDataFromStorage<Vod[]>('vod', (stored) => {
        const all = [...(stored ?? [])];
        const seen = new Set(all.map(makeVodKey));
        deduplicateInto(all, newVods, seen, makeVodKey);
        saveDataToStorage('vod', all);
      });
      loadDataFromStorage<Assign[]>('assign', (stored) => {
        const all = [...(stored ?? [])];
        const seen = new Set(all.map((a) => makeItemKey(a.courseId, a.title, a.dueDate ?? '')));
        deduplicateInto(all, newAssigns, seen, (a) => makeItemKey(a.courseId, a.title, a.dueDate ?? ''));
        saveDataToStorage('assign', all);
      });
      loadDataFromStorage<Quiz[]>('quiz', (stored) => {
        const all = [...(stored ?? [])];
        const seen = new Set(all.map((q) => makeItemKey(q.courseId, q.title, q.dueDate ?? '')));
        deduplicateInto(all, newQuizzes, seen, (q) => makeItemKey(q.courseId, q.title, q.dueDate ?? ''));
        saveDataToStorage('quiz', all);
      });

      // State: 대시보드 표시용 필터링된 데이터만
      const filteredNewVods = filterVodsForDisplay(newVods);
      const filteredNewAssigns = filterItemsForDisplay(newAssigns);
      const filteredNewQuizzes = filterItemsForDisplay(newQuizzes);

      setVods((prev) => {
        const seen = new Set(prev.map(makeVodKey));
        const merged = [...prev];
        deduplicateInto(merged, filteredNewVods, seen, makeVodKey);
        return merged;
      });

      setAssigns((prev) => {
        const seen = new Set(prev.map((a) => makeItemKey(a.courseId, a.title, a.dueDate ?? '')));
        const merged = [...prev];
        deduplicateInto(merged, filteredNewAssigns, seen, (a) => makeItemKey(a.courseId, a.title, a.dueDate ?? ''));
        return merged;
      });

      setQuizzes((prev) => {
        const seen = new Set(prev.map((q) => makeItemKey(q.courseId, q.title, q.dueDate ?? '')));
        const merged = [...prev];
        deduplicateInto(merged, filteredNewQuizzes, seen, (q) => makeItemKey(q.courseId, q.title, q.dueDate ?? ''));
        return merged;
      });
    } catch (error) {
      logger.course.warn('강의 추가 데이터 fetch 실패:', error);
    } finally {
      setPendingCourseIds((prev) => {
        const next = new Set(prev);
        next.delete(course.courseId);
        return next;
      });
    }
  }, []);

  const removeCourseData = useCallback((courseId: string) => {
    // Storage: 전체 데이터에서 해당 강의 제거
    loadDataFromStorage<Vod[]>('vod', (stored) => {
      if (stored)
        saveDataToStorage(
          'vod',
          stored.filter((v) => v.courseId !== courseId)
        );
    });
    loadDataFromStorage<Assign[]>('assign', (stored) => {
      if (stored)
        saveDataToStorage(
          'assign',
          stored.filter((a) => a.courseId !== courseId)
        );
    });
    loadDataFromStorage<Quiz[]>('quiz', (stored) => {
      if (stored)
        saveDataToStorage(
          'quiz',
          stored.filter((q) => q.courseId !== courseId)
        );
    });

    // State: 대시보드에서 제거
    setVods((prev) => prev.filter((v) => v.courseId !== courseId));
    setAssigns((prev) => prev.filter((a) => a.courseId !== courseId));
    setQuizzes((prev) => prev.filter((q) => q.courseId !== courseId));
  }, []);

  // 캐시 TTL 기반 자동 갱신 타이머
  useEffect(() => {
    if (remainingTime >= CACHE_TTL_MINUTES) {
      refreshCourseData();
      return;
    }
    const timer = setTimeout(() => setRemainingTime((prev) => prev + 1), REFRESH_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [remainingTime, refreshCourseData]);

  // 탭이 다시 보일 때 캐시 만료 확인 후 즉시 갱신
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const lastRequest = getLastRequestTime();
      if (!lastRequest) return;
      const elapsed = Date.now() - lastRequest;
      if (elapsed >= CACHE_TTL_MS) {
        refreshCourseData();
      } else {
        setRemainingTime(elapsed / REFRESH_INTERVAL_MS);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [refreshCourseData]);

  // 초기 로드: 캐시 확인 후 fetch 또는 캐시 사용 (최초 1회만 실행)
  const initialLoadDone = useRef(false);
  useEffect(() => {
    if (!courses || courses.length === 0) return;
    if (initialLoadDone.current) return;
    initialLoadDone.current = true;

    const lastRequest = getLastRequestTime();
    const now = Date.now();

    if (lastRequest) {
      setRefreshTime(new Date(lastRequest).toLocaleTimeString());
    }

    if (!lastRequest || now - lastRequest >= CACHE_TTL_MS) {
      setIsPending(true);
      refreshCourseData();
    } else {
      const trackedIds = new Set(courses.map((c) => c.courseId));
      const byTracked = <T extends { courseId: string }>(items: T[]) =>
        items.filter((item) => trackedIds.has(item.courseId));

      setRemainingTime((now - lastRequest) / REFRESH_INTERVAL_MS);
      loadDataFromStorage<Vod[]>('vod', (data) => {
        if (data) setVods(filterVodsForDisplay(byTracked(data)));
      });
      loadDataFromStorage<Assign[]>('assign', (data) => {
        if (data) setAssigns(filterItemsForDisplay(byTracked(data)));
      });
      loadDataFromStorage<Quiz[]>('quiz', (data) => {
        if (data) setQuizzes(filterItemsForDisplay(byTracked(data)));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses]);

  return {
    vods,
    assigns,
    quizzes,
    isPending,
    remainingTime,
    refreshTime,
    isError,
    isSessionExpired,
    refreshCourseData,
    addCourseData,
    removeCourseData,
    pendingCourseIds,
  };
}
