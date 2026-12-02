/**
 * S-30 · #169 책등을 누르는 영역(가로 범위) 규칙. 화면·플랫폼과 무관한 순수 함수다.
 * 보이는 책등 크기와 따로, 같은 칸 안에서 옆 책과의 틈을 절반씩 나눠 가진다. 겹치는 곳은 가까운 책이 가져간다.
 */

/** 한 칸에 꽂힌 책등 하나. left는 돌리기 전 왼쪽 위치, angle은 시계 방향 기울기(도), origin은 회전 축 아래 모서리 */
export type SpineFootprint = { left: number; width: number; height: number; angle: number; origin: 'left' | 'right' };
export type TouchRange = { left: number; right: number };

/** 기울어진 책을 포함해 책등이 실제로 차지하는 가로 범위 */
export function spineExtent({ left, width, height, angle, origin }: SpineFootprint): TouchRange {
    if (angle === 0) return { left, right: left + width };
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    // 회전 축(아래 왼쪽 또는 아래 오른쪽 모서리) 기준 네 모서리. y는 위쪽이 음수다.
    const pivot = origin === 'right' ? left + width : left;
    const xs = (origin === 'right' ? [-width, 0] : [0, width]).flatMap(x => [0, -height].map(y => pivot + x * cos - y * sin));
    return { left: Math.min(...xs), right: Math.max(...xs) };
}

/**
 * 한 칸 책들의 누르는 가로 범위. 이웃 책과는 두 책 사이(틈 또는 겹침)의 가운데를 경계로 삼고,
 * 양 끝 책은 벽까지 틈의 절반만큼 넓히되 edgeMax를 넘지 않는다.
 */
export function spineTouchRanges(row: readonly SpineFootprint[], wall: TouchRange, edgeMax: number): TouchRange[] {
    const extents = row.map(spineExtent);
    return extents.map((extent, k) => {
        const left = k === 0
            ? extent.left - Math.min(edgeMax, Math.max(0, (extent.left - wall.left) / 2))
            : (extents[k - 1].right + extent.left) / 2;
        const right = k === extents.length - 1
            ? extent.right + Math.min(edgeMax, Math.max(0, (wall.right - extent.right) / 2))
            : (extent.right + extents[k + 1].left) / 2;
        return { left, right: Math.max(left, right) };
    });
}
