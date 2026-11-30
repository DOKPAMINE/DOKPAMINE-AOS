import type { TimerState } from './timerState';

/** #150 S-41·S-42 진행 중 타이머 상태. 마쳤지만 아직 저장하지 않은 타이머는 'finished'다. */
export type ActiveTimerStatus = 'reading' | 'paused' | 'finished';

export function activeTimerStatus(timer: TimerState): ActiveTimerStatus {
    if (timer.finishedAtMs !== null) return 'finished';
    return timer.runningSinceMs === null ? 'paused' : 'reading';
}

export const ACTIVE_TIMER_LABELS: Record<ActiveTimerStatus, string> = { reading: '읽는 중', paused: '쉬는 중', finished: '저장 전' };

/** #150 미니 타이머 바는 홈을 뺀 탭 화면(책장·캘린더·라운지·마이)에서만 보인다. 타이머 화면·홈·다른 화면에서는 숨긴다. */
const MINI_BAR_PATHS = ['/shelf', '/calendar', '/lounge', '/my'];

export function showsTimerMiniBar(pathname: string): boolean {
    return MINI_BAR_PATHS.includes(pathname);
}
