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
    // 섹션 제목 줄: 제목 오른쪽에 "+ 쓰기". "+ 쓰기"가 없어도 같은 높이(minTouch)이고, 큰 글자로 줄이 모자라면 버튼이 다음 줄로 내려간다.
    // flexWrap 줄은 alignContent 기본값이 위쪽이라 minTouch 높이에서 제목이 위에 붙는다. center로 줄을 세로 가운데에 둔다.
    sectionHeader: { minHeight: sizes.minTouch, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center',
        columnGap: spacing.sm },
    // 글자 위계: 섹션 제목은 굵게, 독후감 행의 "독후감 N"은 medium, 미리보기는 본문, 날짜는 작게 muted.
    sectionTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso, flexGrow: 1 },
    headerAction: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: spacing.xs, borderRadius: radii.button },
    headerActionText: { ...typography.label, color: colors.text.muted },
    // #146 섹션 바깥 카드: 마이 "나의 독서" 칸(MySection)처럼 테두리 없이 sandSoft 바탕. 두 섹션의 패딩·간격이 같다.
    // 위·아래·좌우 패딩은 모두 spacing.md로 같고, 제목 줄과 흰 카드 사이는 spacing.sm이다.
    sectionCard: { gap: spacing.sm, padding: spacing.md,
        borderRadius: radii.button, backgroundColor: colors.surface.sandSoft },
    // 흰 안쪽 카드 하나. 한줄평은 그 자체로 눌리고, 독후감은 행들을 얇은 구분선으로만 나눈다(iOS 그룹 목록처럼).
    card: { minHeight: sizes.minTouch, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.xs,
        borderRadius: radii.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line.border, backgroundColor: colors.surface.card },
    group: { borderRadius: radii.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line.border,
        backgroundColor: colors.surface.card, overflow: 'hidden' },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line.border },
    oneLine: { ...typography.body, color: colors.brand.espresso },
    placeholder: { ...typography.body, color: colors.text.muted },
    // 독후감 행: "독후감 N", 본문 2줄 미리보기, 날짜(작게), 세로 가운데의 "›". 행 위아래는 spacing.md, 줄 사이는 좁게.
    reportRow: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
        paddingLeft: spacing.lg, paddingRight: spacing.sm, paddingVertical: spacing.md },
    reportRowText: { flex: 1, gap: spacing.xs / 2 },
    reportNumber: { ...typography.titleSmall, color: colors.brand.espresso },
    // 흰 카드 안 마지막 행 "전체 보기 ›": 구분선 위, 가운데 정렬, 44dp 이상.
    seeAllRow: { minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
        paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
    rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    // 책 정보 줄 제목 옆 공개/비공개 칩. 색이 아니라 글자로 구분한다.
    chip: { alignSelf: 'flex-start', ...typography.caption, color: colors.text.muted, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    // 독후감 상세 본문: Card 안에서 본문보다 조금 크게, 줄 간격은 넉넉하게.
    reportBody: { ...typography.body, fontSize: typography.title.fontSize, lineHeight: (typography.title.fontSize ?? 0) + spacing.md,
        color: colors.brand.espresso },
    // 독후감 전체 목록은 화면 남은 높이를 목록이 쓰고, 행들은 감상 화면과 같은 흰 카드 하나 안에 구분선으로 나눈다.
    list: { flex: 1 },
    listContent: { flexGrow: 0 },
});
