import { ACTIVE_TIMER_LABELS, activeTimerStatus, showsTimerMiniBar } from '../activeTimer';
import { applyTimerChange, READING_CHECK_MS } from '../timerFlow';
import { elapsedMs, finishTimer, pauseTimer, resumeTimer, startTimer } from '../timerState';

const start = () => startTimer('session', 'book', 84, 1000);

test('FR-02 S-41 S-42 진행 중 타이머 상태를 읽는 중·쉬는 중·저장 전으로 나눠요', () => {
    expect(activeTimerStatus(start())).toBe('reading');
    expect(activeTimerStatus(pauseTimer(start(), 2000))).toBe('paused');
    expect(activeTimerStatus(finishTimer(start(), 2000))).toBe('finished');
    expect(ACTIVE_TIMER_LABELS).toEqual({ reading: '읽는 중', paused: '쉬는 중', finished: '저장 전' });
});

test.each([
    ['/shelf', true], ['/calendar', true], ['/lounge', true], ['/my', true],
    ['/', false], ['/reading-start', false], ['/book/1', false], ['/lounge/search', false],
])('FR-02 S-30 S-60 S-70 S-80 미니 타이머 바는 홈을 뺀 탭 화면에서만 보여요: %s → %s', (pathname, shown) => {
    expect(showsTimerMiniBar(pathname)).toBe(shown);
});

test('FR-02 FR-15 S-42 S-46 쉬기·다시 읽기 전에 90분 확인 경계를 먼저 적용해요', () => {
    const paused = applyTimerChange(start(), 0, pauseTimer, 1000 + READING_CHECK_MS * 2);
    expect(paused.runningSinceMs).toBeNull();
    expect(elapsedMs(paused, 1000 + READING_CHECK_MS * 2)).toBe(READING_CHECK_MS);
    const resumed = applyTimerChange(pauseTimer(start(), 61000), 0, resumeTimer, 100000);
    expect(resumed.runningSinceMs).toBe(100000);
    expect(elapsedMs(resumed, 101000)).toBe(61000);
});
