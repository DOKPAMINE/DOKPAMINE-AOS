/**
 * FR-15 · S-73: 초 단위 집계에서 분 미만은 버리고 시간·분으로 표시한다.
 * #159 1시간 미만이면 "N분"만, 1시간 이상이면 "N시간 M분", 분이 0이면 "N시간"이다.
 */
export function rankingTimeLabel(seconds: number): string {
    const minutes = Number.isFinite(seconds) ? Math.floor(Math.max(0, seconds) / 60) : 0;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest}분`;
    return rest === 0 ? `${hours}시간` : `${hours}시간 ${rest}분`;
}
