import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

export const styles = StyleSheet.create({
    heading: { ...typography.title, color: colors.brand.espresso },
    body: { ...typography.body, color: colors.brand.espresso },
    meta: { ...typography.bodySmall, color: colors.text.muted },
    switch: { minHeight: sizes.minTouch, minWidth: sizes.minTouch },
    // S-80 연속 독서일 · 누적 기록. 높이를 고정하지 않고 줄바꿈해 큰 글자에서도 잘리지 않는다.
    subheading: { ...typography.titleSmall, color: colors.brand.espresso },
    // S-80 닉네임 카드 안의 연속 독서일. 왼쪽 chip 바탕 동그라미(지름 36, 큰 글자에서 커짐) 안 불꽃, 오른쪽에 두 줄 글자.
    streak: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    streakCircle: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.chip },
    streakText: { flex: 1, gap: spacing.xs },
    streakValue: { ...typography.heading, color: colors.brand.espresso },
    streakBest: { ...typography.bodySmall, color: colors.text.muted },
    // S-80 "나의 독서" 흰 카드. 안쪽 바탕 칸 없이 총 독서시간 → 타일 → 구분선 → 장르별 순서이며 사이 간격은 spacing.lg다.
    readingCard: { gap: spacing.lg },
    cardTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso },
    totals: { gap: spacing.lg },
    totalBlock: { gap: spacing.xs },
    small: { ...typography.bodySmall, color: colors.text.muted },
    // 큰 숫자와 "읽었어요"는 글자 기준선을 맞춘다. 큰 글자에서는 "읽었어요"가 다음 줄로 간다.
    totalLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: spacing.sm },
    totalLineStacked: { flexDirection: 'column', alignItems: 'flex-start' },
    // 숫자 칸은 늘어나지 않고 숫자 글자 폭만큼만 차지한다(줄 정렬 기준선은 첫 자식인 숫자 글자).
    totalValueWrap: { flexShrink: 1, alignSelf: 'flex-start' },
    totalValue: { ...typography.stat, color: colors.brand.espresso },
    // 숫자 아래 camel 밑줄: 두께 4, 끝이 둥글고 길이는 숫자 칸 폭 전체다.
    totalUnderline: { alignSelf: 'stretch', height: spacing.xs, borderRadius: spacing.xs / 2, marginTop: spacing.xs,
        backgroundColor: colors.brand.camel },
    // 읽은 책·완독 타일 2개. 평소 가로로 나란히(사이 spacing.sm), 큰 글자에서는 세로로 쌓는다.
    tiles: { gap: spacing.sm },
    tilesRow: { flexDirection: 'row' },
    // 타일 높이는 동그라미 32 + 위아래 spacing.md로 약 56이고, 고정하지 않아 큰 글자에서 늘어난다.
    tile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: spacing.xxl + spacing.md * 2,
        paddingVertical: spacing.md, paddingHorizontal: spacing.md, borderRadius: radii.button, backgroundColor: colors.surface.sandSoft },
    tileGrow: { flex: 1 },
    tileCircle: { width: spacing.xxl, height: spacing.xxl, borderRadius: spacing.xxl / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors.surface.card },
    tileLabel: { ...typography.bodySmall, color: colors.text.muted, flex: 1 },
    tileValue: { ...typography.titleSmall, color: colors.brand.espresso, textAlign: 'right' },
    divider: { height: 1, backgroundColor: colors.line.border },
    genres: { gap: spacing.md },
    // 제목 "마이" 오른쪽 설정 아이콘 버튼. 누르는 영역은 44dp 이상이다.
    settingsButton: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    settingsPressed: { opacity: 0.6 },
    // NFR-04 동기화 문제 경고 카드. 오류 배경·글자 토큰으로 평소 카드와 구분한다.
    warningCard: { padding: spacing.lg, gap: spacing.md, borderRadius: radii.card, backgroundColor: colors.state.errorBg },
    warningHeading: { ...typography.title, color: colors.state.error },
    warningItem: { gap: spacing.sm },
});
