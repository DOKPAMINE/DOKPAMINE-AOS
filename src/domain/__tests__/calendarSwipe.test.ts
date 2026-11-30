import { isHorizontalSwipe, swipeMonthDelta } from '../calendarSwipe';

describe('FR-05 S-60 달력 옆으로 밀기 판정', () => {
    test('FR-05 S-60 가로 이동이 세로의 2배를 넘고 12 이상일 때만 가로 밀기로 봐요', () => {
        expect(isHorizontalSwipe(30, 10)).toBe(true);
        expect(isHorizontalSwipe(-30, 10)).toBe(true);
        expect(isHorizontalSwipe(20, 10)).toBe(false);
        expect(isHorizontalSwipe(11, 0)).toBe(false);
        expect(isHorizontalSwipe(12, 0)).toBe(true);
        expect(isHorizontalSwipe(5, 60)).toBe(false);
    });

    test('FR-05 S-60 왼쪽으로 카드 폭의 25% 이상 밀면 다음 달, 오른쪽이면 이전 달이에요', () => {
        expect(swipeMonthDelta(-80, 0, 320)).toBe(1);
        expect(swipeMonthDelta(80, 0, 320)).toBe(-1);
        expect(swipeMonthDelta(-79, 0, 320)).toBe(0);
    });

    test('FR-05 S-60 거리가 짧아도 같은 방향으로 빠르게 튕기면 넘기고 살짝 스치면 그대로예요', () => {
        expect(swipeMonthDelta(-40, -0.5, 320)).toBe(1);
        expect(swipeMonthDelta(40, 0.6, 320)).toBe(-1);
        expect(swipeMonthDelta(-39, -2, 320)).toBe(0);
        expect(swipeMonthDelta(-50, 0.8, 320)).toBe(0);
        expect(swipeMonthDelta(-50, -0.4, 320)).toBe(0);
    });

    test('FR-05 S-60 카드 폭을 모르면 속도 기준만 써요', () => {
        expect(swipeMonthDelta(-200, 0, 0)).toBe(0);
        expect(swipeMonthDelta(-60, -1, 0)).toBe(1);
    });
});
