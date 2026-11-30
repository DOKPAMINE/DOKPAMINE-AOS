import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

/** #132 FR-09 S-80 좋아요한 감상 미리보기 칸과 S-80 하위 좋아요한 감상 목록. 색·글자·간격은 토큰만 쓴다. */
export const likedStyles = StyleSheet.create({
    // S-80 미리보기 섹션: 카드 밖 제목 줄 + 흰 카드 하나. 제목은 "나의 독서" 카드 제목과 같은 굵은 글자다.
    section: { gap: spacing.sm },
    sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.sm },
    sectionTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso, flexShrink: 1 },
    card: { borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border, backgroundColor: colors.surface.card, overflow: 'hidden' },
    cardState: { padding: spacing.lg },
    // 줄 하나: 좌우 spacing.md, 위아래 spacing.sm. 높이를 고정하지 않아 큰 글자에서 늘어나고 누르는 영역은 44dp 이상이다.
    row: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.md,
        paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
    rowDivider: { height: 1, marginHorizontal: spacing.md, backgroundColor: colors.line.border },
    rowText: { flex: 1, gap: spacing.xs / 2 },
    rowTitle: { ...typography.titleSmall, color: colors.brand.espresso },
    rowMeta: { ...typography.bodySmall, color: colors.text.muted },
    // 미리보기 제목 오른쪽 "전체 보기 >". 누르는 영역은 44dp 이상이다.
    seeAll: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
        paddingLeft: spacing.sm, borderRadius: radii.button },
    seeAllText: { ...typography.label, color: colors.text.muted },
    pressed: { opacity: 0.6 },
    // 전체 목록: 화면 남은 높이를 목록이 쓴다.
    list: { flex: 1 },
    listContent: { gap: spacing.xl, paddingBottom: spacing.xl },
    // #148 책 묶음: 바깥 카드 없이 책 정보 줄 아래 사람 카드 묶음(ReportGroup).
    group: { gap: spacing.md },
    restart: { gap: spacing.sm },
});
