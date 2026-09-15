/**
 * VOD 고유 키
 *
 * url이 활동의 실제 식별자다. 제목은 같은 주차 안에서 중복될 수 있어
 * (교수가 두 영상에 같은 이름을 붙이는 경우) 키로 쓰면 중복 제거 과정에서 영상이 사라진다.
 * 인자 순서를 헷갈릴 여지를 없애려 객체를 받는다.
 */
export const makeVodKey = (vod: { courseId: string; url: string; week: number }) =>
  `${vod.courseId}-${vod.url}-${vod.week}`;
export const makeItemKey = (courseId: string, title: string, dueDate: string) => `${courseId}-${title}-${dueDate}`;
export const makeVodGroupKey = (courseId: string, subject: string, range: string | null) =>
  `${courseId}-${subject}-${range}`;
