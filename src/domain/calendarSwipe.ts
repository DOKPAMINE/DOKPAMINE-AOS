/**
 * S-60 달력 카드를 옆으로 밀어 달을 넘기는 규칙(#152). 화면·제스처 라이브러리와 무관한 순수 함수다.
 * dx·dy는 손가락 이동 거리(dp), vx는 가로 속도(dp/ms)이며 PanResponder의 gestureState 값과 같은 단위다.
 */

/** 이 거리보다 적게 움직이면 날짜 탭으로 보고 제스처를 가져가지 않는다. */
export const SWIPE_CLAIM_DISTANCE = 12;
/** 가로 이동이 세로 이동의 이 배수를 넘어야 가로 밀기로 본다(세로 스크롤과 충돌 방지). */
export const SWIPE_AXIS_RATIO = 2;
/** 카드 폭에서 이 비율 이상 밀면 달을 넘긴다. */
export const SWIPE_COMMIT_RATIO = 0.25;
/** 거리가 모자라도 이 속도 이상으로 튕기면 달을 넘긴다. */
export const SWIPE_COMMIT_VELOCITY = 0.5;
/** 빠르게 튕겨도 이 거리는 넘어야 한다(살짝 스친 터치 무시). */
export const SWIPE_MIN_FLICK_DISTANCE = 40;

/** 가로 이동이 세로보다 확실히 크고 최소 거리를 넘었을 때만 true */
export function isHorizontalSwipe(dx: number, dy: number): boolean {
    return Math.abs(dx) >= SWIPE_CLAIM_DISTANCE && Math.abs(dx) > Math.abs(dy) * SWIPE_AXIS_RATIO;
}

/**
 * 손을 뗐을 때 넘길 달 수. 왼쪽으로 밀면(dx < 0) 다음 달(+1), 오른쪽으로 밀면 이전 달(-1), 모자라면 0(제자리).
 * 폭을 모르면(0 이하) 거리 기준 없이 속도 기준만 쓴다.
 */
export function swipeMonthDelta(dx: number, vx: number, width: number): -1 | 0 | 1 {
    const distance = Math.abs(dx);
    const far = width > 0 && distance >= width * SWIPE_COMMIT_RATIO;
    const flick = distance >= SWIPE_MIN_FLICK_DISTANCE && Math.abs(vx) >= SWIPE_COMMIT_VELOCITY && Math.sign(vx) === Math.sign(dx);
    if (!far && !flick) return 0;
    return dx < 0 ? 1 : -1;
}
