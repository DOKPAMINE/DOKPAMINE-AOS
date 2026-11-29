import { StyleSheet } from 'react-native';
import { colors, radii, sizes, spacing, typography } from '../theme';

export const reviewStyles = StyleSheet.create({
    container: { flex: 1 },
    section: { gap: spacing.sm },
    heading: { ...typography.title, color: colors.brand.espresso },
    body: { ...typography.body, color: colors.brand.espresso },
    label: { ...typography.label, color: colors.brand.espresso },
    meta: { ...typography.bodySmall, color: colors.text.muted },
    error: { ...typography.bodySmall, color: colors.state.error },
    input: { ...typography.body, color: colors.brand.espresso, backgroundColor: colors.surface.card,
        borderColor: colors.line.border, borderWidth: 1, borderRadius: radii.small,
        minHeight: sizes.minTouch, padding: spacing.md, textAlignVertical: 'top' },
    multiline: { minHeight: sizes.minTouch * 3 },
    pressed: { backgroundColor: colors.surface.sandSoft },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    // AGENTS.md 7: 카드의 수정·삭제 버튼은 글자 길이와 상관없이 가로·세로 모두 44dp 이상 눌린다.
    action: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, padding: spacing.sm, justifyContent: 'center', alignItems: 'center' },
    dimmed: { opacity: 0.6 },
    // #146 S-50 맨 위 책 정보 한 줄: 작은 표지 + 제목·저자. 큰 글자에서는 제목이 여러 줄로 늘어난다.
    bookRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    bookText: { flex: 1, gap: spacing.xs },
    // 섹션 제목 줄: 제목 오른쪽에 "+ 쓰기"·"전체 보기 ›"·"삭제". 큰 글자로 줄이 모자라면 버튼이 다음 줄로 내려간다.
    sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
    sectionTitle: { ...typography.title, color: colors.brand.espresso, flexGrow: 1 },
    headerAction: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: spacing.xs, borderRadius: radii.button },
    headerActionText: { ...typography.label, color: colors.text.muted },
    // 한줄평 카드: 있으면 문장을 크게, 없으면 안내를 muted로. 카드 전체가 눌린다.
    card: { minHeight: sizes.minTouch, padding: spacing.lg, gap: spacing.sm, borderRadius: radii.card, borderWidth: 1,
        borderColor: colors.line.border, backgroundColor: colors.surface.card },
    oneLine: { ...typography.titleLarge, color: colors.brand.espresso },
    placeholder: { ...typography.body, color: colors.text.muted },
    // 독후감 행: 번호·날짜와 공개 칩, 본문 2줄 미리보기.
    reportList: { gap: spacing.sm },
    reportRow: { minHeight: sizes.minTouch, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs,
        borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border, backgroundColor: colors.surface.card },
    rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    // 공개/비공개는 색이 아니라 글자로 구분한다.
    chip: { ...typography.caption, color: colors.text.muted, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    // 독후감 전체 목록은 화면 남은 높이를 목록이 쓴다.
    list: { flex: 1 },
    listContent: { gap: spacing.sm, paddingBottom: spacing.xl },
});
