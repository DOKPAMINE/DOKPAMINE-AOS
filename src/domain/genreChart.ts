/**
 * #152 S-62·S-80 장르 비율 막대와 범례의 조각 규칙. 캘린더 월간 통계(시간)와 마이 나의 독서(권수)가 같이 쓴다.
 * weight는 시간(초)이나 권수처럼 비율을 낼 수 있는 0 이상의 수다.
 */

/** 장르가 이 수보다 많으면 상위 GENRE_CHART_TOP개만 남기고 나머지를 "그 외"로 합친다. */
export const GENRE_CHART_MAX = 6;
export const GENRE_CHART_TOP = 5;
export const OTHER_GENRE_LABEL = '그 외';

export interface GenreWeight {
    readonly label: string;
    readonly weight: number;
}

export interface GenreSlice extends GenreWeight {
    /** "그 외"로 합친 조각이면 true */
    readonly other: boolean;
}

/**
 * 많이 읽은 순서로 정렬된 장르를 막대 조각으로 바꾼다. 0 이하 값은 뺀다.
 * 6개 이하면 그대로, 7개 이상이면 상위 5개 + "그 외"(나머지 합)다.
 */
export function genreSlices(items: readonly GenreWeight[]): GenreSlice[] {
    const positive = items.filter(item => item.weight > 0);
    if (positive.length <= GENRE_CHART_MAX) return positive.map(item => ({ label: item.label, weight: item.weight, other: false }));
    const top = positive.slice(0, GENRE_CHART_TOP).map(item => ({ label: item.label, weight: item.weight, other: false }));
    const rest = positive.slice(GENRE_CHART_TOP).reduce((sum, item) => sum + item.weight, 0);
    return [...top, { label: OTHER_GENRE_LABEL, weight: rest, other: true }];
}
