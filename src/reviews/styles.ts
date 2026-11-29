import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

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
    // AGENTS.md 7: 맨 아래 삭제 글자 버튼은 글자 길이와 상관없이 가로·세로 모두 44dp 이상 눌린다.
    deleteButton: { alignSelf: 'center', minHeight: sizes.minTouch, minWidth: sizes.minTouch, paddingHorizontal: spacing.md,
        justifyContent: 'center', alignItems: 'center', borderRadius: radii.button },
    deleteText: { ...typography.label, color: colors.state.error, textAlign: 'center' },
    dimmed: { opacity: 0.6 },
    // #146 S-50 맨 위 책 정보 한 줄: 작은 표지 + 제목·저자. 큰 글자에서는 제목이 여러 줄로 늘어난다.
    bookRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    // 표지 둥근 모서리와 얇은 테두리. 사진이 모서리 밖으로 나오지 않게 자른다.
    cover: { borderRadius: radii.small, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line.border, overflow: 'hidden' },
    bookText: { flex: 1, gap: spacing.xs },
    bookTitle: { flexShrink: 1 },
    // 섹션 제목 줄: 제목 오른쪽에 "+ 쓰기"·"전체 보기 ›". 큰 글자로 줄이 모자라면 버튼이 다음 줄로 내려간다.
    sectionHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
    sectionTitle: { ...typography.title, color: colors.brand.espresso, flexGrow: 1 },
    headerAction: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: spacing.xs, borderRadius: radii.button },
    headerActionText: { ...typography.label, color: colors.text.muted },
    // #146 섹션 바깥 카드: 마이 "나의 독서" 칸(MySection)처럼 테두리 없이 sandSoft 바탕. 안쪽 카드는 흰 card다.
    sectionCard: { gap: spacing.md, padding: spacing.md, borderRadius: radii.button, backgroundColor: colors.surface.sandSoft },
    // 바깥 카드 맨 아래 "전체 보기 ›".
    sectionFooter: { alignItems: 'center' },
    // 한줄평 안쪽 카드: 문장을 크게. 카드 전체가 눌린다. 독후감 행도 같은 흰 바탕·테두리다.
    card: { minHeight: sizes.minTouch, padding: spacing.lg, gap: spacing.sm, borderRadius: radii.card, borderWidth: 1,
        borderColor: colors.line.border, backgroundColor: colors.surface.card },
    oneLine: { ...typography.titleLarge, color: colors.brand.espresso },
    placeholder: { ...typography.body, color: colors.text.muted },
    // 독후감 행: "독후감 N"(굵게), 본문 2줄 미리보기, 날짜(작게), 오른쪽 끝 "›".
    reportList: { gap: spacing.sm },
    reportRow: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
        paddingLeft: spacing.lg, paddingRight: spacing.sm, paddingVertical: spacing.md,
        borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border, backgroundColor: colors.surface.card },
    reportRowText: { flex: 1, gap: spacing.xs },
    reportNumber: { ...typography.titleSmall, fontFamily: fontFamilies.bold, color: colors.brand.espresso },
    rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    // 책 정보 줄 제목 옆 공개/비공개 칩. 색이 아니라 글자로 구분한다.
    chip: { alignSelf: 'flex-start', ...typography.caption, color: colors.text.muted, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    // 독후감 상세 본문: Card 안에서 본문보다 조금 크게, 줄 간격은 넉넉하게.
    reportBody: { ...typography.body, fontSize: typography.title.fontSize, lineHeight: (typography.title.fontSize ?? 0) + spacing.md,
        color: colors.brand.espresso },
    // 독후감 전체 목록은 화면 남은 높이를 목록이 쓴다.
    list: { flex: 1 },
    listContent: { gap: spacing.sm, paddingBottom: spacing.xl },
});
