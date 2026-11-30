import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState, type ComponentProps } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { Card, GenreChart, StateView } from '../components';
import { monthlyTotalDuration } from '../domain/calendarRules';
import type { ReadingStreak, ReadingTotals } from '../domain/readingSummary';
import { colors, sizes, spacing } from '../theme';
import { styles } from './styles';

/** 글자 배율이 이 값 이상이면 "읽었어요"를 다음 줄로, 타일 2개를 세로로 쌓는다(공통 장르 그래프 범례와 같은 기준). */
const STACK_FONT_SCALE = 1.3;
/** 연속 독서 불꽃 동그라미 지름 36 */
const STREAK_CIRCLE = spacing.xxl + spacing.xs;
const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/**
 * S-80 연속 독서일. 닉네임 카드 안에 두고 "3일 연속 독서 중, 최고 기록 3일"처럼 한 요소로 읽는다.
 * 왼쪽 chip 바탕 동그라미 안 불꽃, 오른쪽에 연속일(굵게)과 최고 기록(작게, muted)을 위아래로 둔다.
 * 연속 0일이면 "연속 독서 0일"과 최고 기록만 보여 준다. 불꽃은 꾸밈이라 숨기고, 큰 글자에서는 동그라미와 함께 커진다.
 */
export function StreakSummary({ streak }: { streak: ReadingStreak }) {
    const { fontScale } = useWindowDimensions();
    const title = streak.current > 0 ? `${streak.current}일 연속 독서 중` : '연속 독서 0일';
    const best = `최고 기록 ${streak.best}일`;
    const circle = Math.round(STREAK_CIRCLE * Math.max(1, fontScale));
    return <View testID="streak" accessible accessibilityRole="text" accessibilityLabel={`${title}, ${best}`}
        style={styles.streak}>
        <View testID="streak-circle" {...hidden} style={[styles.streakCircle, { width: circle, height: circle, borderRadius: circle / 2 }]}>
            <MaterialCommunityIcons testID="streak-icon" name="fire" size={Math.round(circle * 0.6)} color={colors.brand.camel} {...hidden} />
        </View>
        <View style={styles.streakText}>
            <Text style={styles.streakValue}>{title}</Text>
            <Text testID="streak-best" style={styles.streakBest}>{best}</Text>
        </View>
    </View>;
}

/** S-80 가로 타일 하나: 흰 동그라미 안 아이콘 → 라벨 → 오른쪽 끝 "N권". "읽은 책 1권"처럼 한 요소로 읽는다. 높이를 고정하지 않아 큰 글자에서 늘어난다. */
function SummaryTile({ icon, label, value, grow }: {
    icon: ComponentProps<typeof MaterialCommunityIcons>['name']; label: string; value: string; grow: boolean;
}) {
    return <View testID="summary-tile" accessible accessibilityRole="text" accessibilityLabel={`${label} ${value}`}
        style={[styles.tile, grow && styles.tileGrow]}>
        <View {...hidden} style={styles.tileCircle}>
            <MaterialCommunityIcons name={icon} size={Math.round(sizes.icon * 0.75)} color={colors.text.muted} {...hidden} />
        </View>
        <Text style={styles.tileLabel}>{label}</Text>
        <Text style={styles.tileValue}>{value}</Text>
    </View>;
}

/**
 * S-80 "나의 독서" 카드: 안쪽 칸 없이 흰 카드 하나에
 * 지금까지 총 독서시간(큰 숫자 + 숫자 폭 camel 밑줄 + "읽었어요") → 읽은 책·완독 타일 2개 → 구분선 → 전체 장르별 그래프를 차례로 둔다.
 * 읽은 책이 없으면 장르 그래프 대신 빈 안내를 보여 준다.
 */
export function MyReadingCard({ totals }: { totals: ReadingTotals }) {
    const { fontScale } = useWindowDimensions();
    const stacked = fontScale >= STACK_FONT_SCALE;
    const total = monthlyTotalDuration(totals.totalSeconds);
    // 밑줄 폭은 숫자 글자의 실제 폭(onLayout)이다. 재기 전에는 밑줄을 그리지 않는다.
    const [valueWidth, setValueWidth] = useState(0);
    const after = <Text style={styles.small}>읽었어요</Text>;
    return <Card>
        <View testID="my-reading" style={styles.readingCard}>
            <Text accessibilityRole="header" style={styles.cardTitle}>나의 독서</Text>
            <View testID="my-section-totals" style={styles.totals}>
                <View accessible accessibilityRole="text" accessibilityLabel={`총 독서시간 ${total}`} style={styles.totalBlock}>
                    <Text style={styles.small}>지금까지</Text>
                    {/* 숫자와 "읽었어요"는 한 줄에서 글자 기준선을 맞춘다. 큰 글자에서는 "읽었어요"를 밑줄 아래 다음 줄로 내린다. */}
                    <View testID="total-line" style={styles.totalLine}>
                        <Text testID="total-value" style={styles.totalValue}
                            onLayout={event => setValueWidth(Math.round(event.nativeEvent.layout.width))}>{total}</Text>
                        {!stacked && after}
                    </View>
                    {/* 밑줄은 줄 바깥 아래에 따로 두고 폭만 숫자 글자 폭에 맞춘다("읽었어요" 제외). */}
                    <View testID="total-underline" {...hidden} style={[styles.totalUnderline, { width: valueWidth }]} />
                    {stacked && after}
                </View>
                <View testID="summary-tiles" style={[styles.tiles, !stacked && styles.tilesRow]}>
                    <SummaryTile icon="book-open-outline" label="읽은 책" value={`${totals.booksReadCount}권`} grow={!stacked} />
                    <SummaryTile icon="check-circle-outline" label="완독" value={`${totals.completedBooks}권`} grow={!stacked} />
                </View>
            </View>
            <View testID="my-reading-divider" {...hidden} style={styles.divider} />
            {totals.byGenre.length === 0
                ? <StateView kind="empty" message="아직 독서 기록이 없어요." />
                : <View testID="my-section-genres" style={styles.genres}>
                    <Text accessibilityRole="header" style={styles.subheading}>전체 장르별</Text>
                    {/* #152 캘린더 월간 통계와 같은 공통 장르 그래프(비율 막대 하나 + 범례) */}
                    <GenreChart items={totals.byGenre.map(genre => ({ label: genre.label, weight: genre.books }))}
                        formatValue={books => `${books}권`} />
                </View>}
        </View>
    </Card>;
}
