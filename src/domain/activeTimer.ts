import type { TimerState } from './timerState';

/** #150 S-41·S-42 진행 중 타이머 상태. 마쳤지만 아직 저장하지 않은 타이머는 'finished'다. */
export type ActiveTimerStatus = 'reading' | 'paused' | 'finished';

export function activeTimerStatus(timer: TimerState): ActiveTimerStatus {
    if (timer.finishedAtMs !== null) return 'finished';
    return timer.runningSinceMs === null ? 'paused' : 'reading';
}

export const ACTIVE_TIMER_LABELS: Record<ActiveTimerStatus, string> = { reading: '읽는 중', paused: '쉬는 중', finished: '저장 전' };

/**
 * #150 미니 타이머 바는 홈을 뺀 탭(책장·캘린더·라운지·마이)에서만 보인다.
 * #175 경로가 아니라 하단 탭의 선택된 탭 이름으로 판단한다. 타이머 화면 등 다른 화면이 탭 위에 덮여 있는 동안에는
 * 탭 영역이 보이지 않으므로 그동안 바를 넣고 빼지 않고, 탭으로 돌아왔을 때 맞춘다(TimerMiniBar).
 */
const MINI_BAR_TABS = ['shelf', 'calendar', 'lounge', 'my'];

export function showsTimerMiniBar(tabName: string): boolean {
    return MINI_BAR_TABS.includes(tabName);
}
