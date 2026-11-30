import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { genreSlices, type GenreWeight } from '../domain/genreChart';
import { colors, spacing, typography } from '../theme';

/** #152 많이 읽은 장르부터 쓰는 조각·점 색. 5개를 넘으면 처음 색부터 반복하고 "그 외"는 sand다. */
const GENRE_COLORS = Object.values(colors.genre);
export function genreColor(index: number): string {
    return GENRE_COLORS[index % GENRE_COLORS.length];
}

/** 막대 높이 14, 아주 작은 조각도 보이는 최소 폭 4, 범례 점 지름 8 */
const BAR_HEIGHT = spacing.md + 2;
const MIN_SEGMENT = spacing.xs;
const DOT = spacing.sm;
/** 글자 배율이 이 값 이상이면 범례를 1열로 둔다. */
const ONE_COLUMN_FONT_SCALE = 1.3;

/**
 * #152 S-62·S-80 공통 장르 그래프: 카드 폭 막대 하나를 장르 비율대로 나눠 칠하고, 아래에 2열 범례(색 점·이름·값)를 둔다.
 * 막대는 꾸밈이라 보조 기술에서 숨기고, 범례 칸마다 "장르 이름, 값"으로 읽는다. 장르가 7개 이상이면 상위 5개 + "그 외"다.
 */
export function GenreChart({ items, formatValue }: { items: readonly GenreWeight[]; formatValue: (weight: number) => string }) {
    const { fontScale } = useWindowDimensions();
    const oneColumn = fontScale >= ONE_COLUMN_FONT_SCALE;
    const slices = genreSlices(items).map((slice, index) => ({
        ...slice, value: formatValue(slice.weight), color: slice.other ? colors.brand.sand : genreColor(index),
    }));
    return (
        <View testID="genre-chart" style={styles.chart}>
            <View testID="genre-bar" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                style={styles.bar}>
                {slices.map(slice => (
                    <View key={slice.label} testID="genre-segment" style={[styles.segment, { flexGrow: slice.weight, backgroundColor: slice.color }]} />
                ))}
            </View>
            <View testID="genre-legend" style={styles.legend}>
                {slices.map((slice, index) => (
                    <View key={slice.label} testID="genre-legend-item" accessible accessibilityRole="text"
                        accessibilityLabel={`${slice.label}, ${slice.value}`}
                        style={[styles.item, oneColumn ? styles.itemFull : index % 2 === 0 ? styles.itemLeft : styles.itemRight]}>
                        <View testID="genre-dot" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                            style={[styles.dot, { backgroundColor: slice.color }]} />
                        <Text style={styles.label}>{slice.label}</Text>
                        <Text style={styles.value}>{slice.value}</Text>
                    </View>
                ))}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    chart: { gap: spacing.md },
    // 조각 사이 틈 없이 양끝만 둥글게 자른다.
    bar: { flexDirection: 'row', width: '100%', height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    segment: { flexBasis: 0, flexShrink: 0, minWidth: MIN_SEGMENT, height: '100%' },
    legend: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.sm },
    // 높이를 고정하지 않고 이름은 줄바꿈해 큰 글자에서도 잘리지 않는다.
    item: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    itemLeft: { width: '50%', paddingRight: spacing.md },
    itemRight: { width: '50%', paddingLeft: spacing.md },
    itemFull: { width: '100%' },
    dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
    label: { ...typography.bodySmall, color: colors.brand.espresso, flex: 1 },
    value: { ...typography.bodySmall, color: colors.text.muted, textAlign: 'right' },
});
