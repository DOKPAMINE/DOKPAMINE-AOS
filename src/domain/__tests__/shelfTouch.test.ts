import { spineExtent, spineTouchRanges, type SpineFootprint } from '../shelfTouch';

const upright = (left: number, width = 20): SpineFootprint => ({ left, width, height: 100, angle: 0, origin: 'left' });
const wall = { left: 0, right: 200 };

describe('FR-04 S-30 #169 책등 누르는 영역', () => {
    it('FR-04 S-30 똑바로 선 책은 보이는 폭 그대로 차지해요', () => {
        expect(spineExtent(upright(10))).toEqual({ left: 10, right: 30 });
    });

    it('FR-04 S-30 기운 책은 기울어진 만큼 넓게 차지해요', () => {
        const right = spineExtent({ left: 50, width: 20, height: 100, angle: 30, origin: 'left' });
        expect(right.left).toBeCloseTo(50);
        expect(right.right).toBeCloseTo(50 + 20 * Math.cos(Math.PI / 6) + 100 * Math.sin(Math.PI / 6));
        const left = spineExtent({ left: 50, width: 20, height: 100, angle: -30, origin: 'right' });
        expect(left.right).toBeCloseTo(70);
        expect(left.left).toBeCloseTo(70 - 20 * Math.cos(Math.PI / 6) - 100 * Math.sin(Math.PI / 6));
    });

    it('FR-04 S-30 옆 책과의 틈은 절반씩 나눠 가지고 겹치는 곳은 가운데에서 나눠요', () => {
        const ranges = spineTouchRanges([upright(10), upright(40), upright(55)], wall, 22);
        // 30~40 틈 → 35에서, 60~55 겹침 → 57.5에서 나눠요.
        expect(ranges[0].right).toBe(35);
        expect(ranges[1]).toEqual({ left: 35, right: 57.5 });
        expect(ranges[2].left).toBe(57.5);
    });

    it('FR-04 S-30 양 끝 책은 벽까지 틈의 절반만큼, 최대 edgeMax까지만 넓혀요', () => {
        const [first, last] = spineTouchRanges([upright(10), upright(40)], wall, 22);
        expect(first.left).toBe(5);
        expect(last.right).toBe(60 + 22);
    });
});
