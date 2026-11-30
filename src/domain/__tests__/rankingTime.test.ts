import { rankingTimeLabel } from '../rankingTime';

test.each([
    [0, '0분'], [59, '0분'], [60, '1분'],
    [3599, '59분'], [3600, '1시간'], [3660, '1시간 1분'],
    [10800, '3시간'], [75600, '21시간'], [119.9, '1분'], [15300, '4시간 15분'],
    [-1, '0분'], [NaN, '0분'], [Infinity, '0분'],
])('FR-15 S-73 #159 %s초를 %s으로 표시해요(1시간 미만은 분만, 0분이면 시간만)', (seconds, label) => {
    expect(rankingTimeLabel(seconds)).toBe(label);
});
