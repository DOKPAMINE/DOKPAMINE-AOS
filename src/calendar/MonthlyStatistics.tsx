import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { GenreChart, StateView } from '../components';
import { calendarDuration, monthlyTotalDuration, type MonthlyStats } from '../domain/calendarRules';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

/** #152 아이콘 동그라미 지름: 총 독서시간 44, 세 칸 32. 세 칸 아이콘은 18이다. */
const TOTAL_ICON_CIRCLE = sizes.minTouch;
const ITEM_ICON_CIRCLE = sizes.minTouch - spacing.md;
const ITEM_ICON_SIZE = sizes.icon - 6;

/** #152 S-62 총 독서시간 줄: sandSoft 둥근 상자 안 왼쪽 흰 동그라미 시계 아이콘, 오른쪽 라벨과 큰 시간. 아이콘은 꾸밈이라 보조 기술에서 숨긴다. */
function TotalTime({ value }: { value: string }) {
    return (
        <View testID="stats-total" accessible accessibilityRole="text" accessibilityLabel={`총 독서시간 ${value}`} style={styles.total}>
            <View testID="stats-total-icon" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.totalIcon}>
                <MaterialCommunityIcons name="clock-outline" size={sizes.icon} color={colors.brand.camel} accessible={false} />
            </View>
            <View style={styles.totalText}>
                <Text style={styles.totalLabel}>총 독서시간</Text>
                <Text style={styles.totalValue}>{value}</Text>
            </View>
        </View>
    );
}

/** #152 S-62 세 칸 중 하나: chip 동그라미 아이콘, 숫자, 라벨. "읽은 일수 3일"처럼 한 요소로 읽는다. */
function SummaryItem({ icon, label, value }: { icon: IconName; label: string; value: string }) {
    return (
        <View testID="stats-item" accessible accessibilityRole="text" accessibilityLabel={`${label} ${value}`} style={styles.item}>
            <View testID="stats-item-icon" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.itemIcon}>
                <MaterialCommunityIcons name={icon} size={ITEM_ICON_SIZE} color={colors.text.muted} accessible={false} />
            </View>
            <Text style={styles.itemValue}>{value}</Text>
            <Text style={styles.itemLabel}>{label}</Text>
        </View>
    );
}

/** S-62 월간 통계 / FR-06: 총 독서시간, 읽은 일수·읽은 책·완독, 장르별 막대 */
export function MonthlyStatistics({ title, stats }: { title: string; stats: MonthlyStats }) {
    const items: { icon: IconName; label: string; value: string }[] = [
        { icon: 'calendar-blank-outline', label: '읽은 일수', value: `${stats.readingDayCount}일` },
        { icon: 'book-open-variant', label: '읽은 책', value: `${stats.booksReadCount}권` },
        { icon: 'check-circle-outline', label: '완독', value: `${stats.completedBooks}권` },
    ];
    return (
        <View testID="monthly-statistics" style={styles.statistics}>
            <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
            <TotalTime value={monthlyTotalDuration(stats.totalSeconds)} />
            <View testID="stats-items" style={styles.items}>
                {items.map((item, index) => (
                    <Fragment key={item.label}>
                        {index > 0 && <View testID="stats-item-divider" style={styles.itemDivider} />}
                        <SummaryItem icon={item.icon} label={item.label} value={item.value} />
                    </Fragment>
                ))}
            </View>
            <View testID="stats-divider" style={styles.divider} />
            <View style={styles.genres}>
                <Text accessibilityRole="header" style={styles.subheading}>장르별</Text>
                {stats.byGenre.length === 0
                    ? <StateView kind="empty" message="이 달에는 독서 기록이 없어요." />
                    : <GenreChart items={stats.byGenre.map(genre => ({ label: genre.label, weight: genre.seconds }))} formatValue={calendarDuration} />}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    // #152 S-60 기록/통계 전환의 통계 쪽. 기록 카드와 같은 흰 카드로 보여 준다.
    statistics: { gap: spacing.lg, padding: spacing.lg, backgroundColor: colors.surface.card, borderWidth: 1,
        borderColor: colors.line.border, borderRadius: radii.card },
    // #152 섹션 제목 스타일(heading 21 굵게)
    heading: { ...typography.heading, color: colors.brand.espresso, flexShrink: 1 },
    // 높이를 고정하지 않아 큰 글자에서는 글자 줄이 늘어난다.
    total: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.button,
        backgroundColor: colors.surface.sandSoft },
    totalIcon: { width: TOTAL_ICON_CIRCLE, height: TOTAL_ICON_CIRCLE, borderRadius: TOTAL_ICON_CIRCLE / 2, alignItems: 'center',
        justifyContent: 'center', backgroundColor: colors.surface.card },
    // #152 라벨과 시간은 아이콘 오른쪽에 왼쪽 정렬로 위아래 붙이고, 묶음은 상자 세로 가운데에 둔다.
    totalText: { flex: 1, gap: spacing.xs, justifyContent: 'center', alignItems: 'flex-start' },
    totalLabel: { ...typography.bodySmall, color: colors.text.muted, textAlign: 'left' },
    totalValue: { ...typography.heading, fontFamily: fontFamilies.medium, color: colors.brand.espresso, textAlign: 'left' },
    items: { flexDirection: 'row', alignItems: 'stretch' },
    item: { flex: 1, flexBasis: 0, alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.xs },
    itemIcon: { width: ITEM_ICON_CIRCLE, height: ITEM_ICON_CIRCLE, borderRadius: ITEM_ICON_CIRCLE / 2, alignItems: 'center',
        justifyContent: 'center', backgroundColor: colors.surface.chip },
    itemValue: { ...typography.title, color: colors.brand.espresso, textAlign: 'center' },
    itemLabel: { ...typography.bodySmall, color: colors.text.muted, textAlign: 'center' },
    itemDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.line.border },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line.border },
    subheading: { ...typography.titleSmall, color: colors.brand.espresso },
    genres: { gap: spacing.md },
});
