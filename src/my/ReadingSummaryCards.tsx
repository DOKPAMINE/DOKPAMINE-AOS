import { Fragment, type PropsWithChildren } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text, View, useWindowDimensions } from 'react-native';
import { Card, GenreChart, StateView } from '../components';
import { monthlyTotalDuration } from '../domain/calendarRules';
import type { ReadingStreak, ReadingTotals } from '../domain/readingSummary';
import { colors, sizes } from '../theme';
import { MySection } from './MySection';
import { styles } from './styles';

/**
 * S-80 연속 독서일. 닉네임 카드 안에 두고 "3일 연속 독서 중, 최고 기록 3일"처럼 한 요소로 읽는다.
 * 연속 0일이면 "연속 독서 0일"과 최고 기록만 보여 준다.
 * 불꽃 아이콘은 꾸밈이라 보조 기술에서 숨기고, 큰 글자에서는 글자와 함께 커진다.
 */
export function StreakSummary({ streak }: { streak: ReadingStreak }) {
    const { fontScale } = useWindowDimensions();
    const title = streak.current > 0 ? `${streak.current}일 연속 독서 중` : '연속 독서 0일';
    const best = `최고 기록 ${streak.best}일`;
    return <View testID="streak" accessible accessibilityRole="text" accessibilityLabel={`${title}, ${best}`}
        style={styles.streak}>
        <View style={styles.streakLine}>
            <MaterialCommunityIcons testID="streak-icon" name="fire" size={Math.round(sizes.icon * fontScale)} color={colors.brand.camel}
                accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
            <Text style={styles.streakValue}>{title}</Text>
        </View>
        <Text testID="streak-best" style={styles.streakBest}>{best}</Text>
    </View>;
}

/** S-80 누적 숫자 하나. "총 독서시간 1시간 30분"처럼 한 요소로 읽는다. 큰 글자에서는 칸 폭을 유지한 채 줄바꿈한다. */
function SummaryItem({ label, value }: { label: string; value: string }) {
    return <View accessible accessibilityRole="text" accessibilityLabel={`${label} ${value}`} style={styles.summaryItem}>
        <Text style={styles.summaryValue}>{value}</Text>
        <Text style={styles.summaryLabel}>{label}</Text>
    </View>;
}

/** S-80 "지금까지" 칸의 내용: 총 독서시간·읽은 책·완독을 같은 폭 3칸에 세로 구분선으로 나눠 보여 준다. */
function TotalsSummary({ totals }: { totals: ReadingTotals }) {
    const items = [
        { label: '총 독서시간', value: monthlyTotalDuration(totals.totalSeconds) },
        { label: '읽은 책', value: `${totals.booksReadCount}권` },
        { label: '완독', value: `${totals.completedBooks}권` },
    ];
    return <View style={styles.summary}>
        {items.map((item, index) => <Fragment key={item.label}>
            {index > 0 && <View testID="summary-divider" style={styles.summaryDivider} />}
            <SummaryItem label={item.label} value={item.value} />
        </Fragment>)}
    </View>;
}

/**
 * S-80 "나의 독서" 카드: 안쪽 칸(MySection) "지금까지"와 "장르별"을 위아래로 둔다.
 * 읽은 책이 없으면 "지금까지" 칸과 빈 안내만 보여 주고 장르별 칸은 두지 않는다.
 * children은 그 아래에 이어 둘 칸이다(#132 "좋아요한 감상" MySection).
 */
export function MyReadingCard({ totals, children }: PropsWithChildren<{ totals: ReadingTotals }>) {
    return <Card>
        <View testID="my-reading" style={styles.readingCard}>
            <Text accessibilityRole="header" style={styles.heading}>나의 독서</Text>
            <MySection testID="my-section-totals" title="지금까지">
                <TotalsSummary totals={totals} />
            </MySection>
            {totals.byGenre.length === 0
                ? <StateView kind="empty" message="아직 독서 기록이 없어요." />
                : <MySection testID="my-section-genres" title="장르별">
                    {/* #152 캘린더 월간 통계와 같은 공통 장르 그래프(비율 막대 하나 + 범례) */}
                    <GenreChart items={totals.byGenre.map(genre => ({ label: genre.label, weight: genre.books }))}
                        formatValue={books => `${books}권`} />
                </MySection>}
            {children}
        </View>
    </Card>;
}
