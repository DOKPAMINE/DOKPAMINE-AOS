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
    bookTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso },
    // 섹션 제목 줄: 왼쪽 굵은 제목(독후감은 옆에 muted 개수), 오른쪽 action. action이 없어도 같은 높이(minTouch)이고,
    // 큰 글자로 줄이 모자라면 action이 다음 줄로 내려간다. flexWrap 줄도 세로 가운데에 둔다(alignContent).
    sectionHeader: { minHeight: sizes.minTouch, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center',
        justifyContent: 'space-between', columnGap: spacing.sm },
    sectionTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, flexShrink: 1 },
    sectionTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso, flexShrink: 1 },
    sectionCount: { ...typography.label, color: colors.text.muted },
    headerAction: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: spacing.xs, borderRadius: radii.button },
    headerActionText: { ...typography.label, color: colors.text.muted },
    // 한줄평·독후감 "+ 쓰기" 작은 주 버튼: 누르는 영역(pillTouch)은 44dp 이상, 보이는 알약(pill)은 espresso 바탕에 camel 글자.
    pillTouch: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
    pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
        borderRadius: radii.pill, backgroundColor: colors.brand.espresso },
    pillText: { ...typography.label, color: colors.brand.camel },
    // 한줄평 카드: sandSoft 바탕, 왼쪽 camel 세로 줄(4pt), camel 큰 따옴표 뒤에 문장(medium). 카드 전체가 눌린다.
    oneLineCard: { minHeight: sizes.minTouch, justifyContent: 'center', gap: spacing.xs, paddingVertical: spacing.md, paddingRight: spacing.md,
        paddingLeft: spacing.md, borderLeftWidth: spacing.xs, borderLeftColor: colors.brand.camel, borderRadius: radii.small,
        backgroundColor: colors.surface.sandSoft },
    oneLinePressed: { opacity: 0.6 },
    quoteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    quoteMark: { ...typography.heading, color: colors.brand.camel },
    oneLine: { ...typography.body, fontFamily: fontFamilies.medium, color: colors.brand.espresso, flex: 1, paddingTop: spacing.xs / 2 },
    placeholder: { ...typography.body, color: colors.text.muted },
    // 독후감 행은 행마다 테두리 있는 흰 카드다. "독후감 N"(굵게) → 미리보기 1줄 → 날짜(작게 muted). 카드 사이 spacing.sm.
    reportList: { gap: spacing.sm },
    // #146 감상 화면에서는 제목 줄을 뺀 독후감 카드들(과 전체 보기)만 바탕색 없이 얇은 border 색 테두리 하나로 감싼다. 안쪽 패딩 spacing.md.
    reportBorder: { padding: spacing.md, borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border },
    // 카드 테두리는 바깥 테두리(line.border)보다 한 단계 진한 brand.sand다.
    reportRow: { minHeight: sizes.minTouch, justifyContent: 'center', gap: spacing.xs, padding: spacing.md,
        borderRadius: radii.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.brand.sand, backgroundColor: colors.surface.card },
    reportNumber: { ...typography.titleSmall, fontFamily: fontFamilies.bold, color: colors.brand.espresso },
    // "전체 보기 (N) ›": 마지막 카드 아래 가운데, 글자 크기만큼의 알약(좌우 spacing.md). 누르는 영역(seeAllTouch)은 44dp 이상이다.
    seeAllTouch: { alignSelf: 'center', minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
    // 알약은 sandSoft 바탕에 sand 테두리, 글자·아이콘은 espresso(medium)로 잘 보이게 한다.
    seeAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
        paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.brand.sand, backgroundColor: colors.surface.sandSoft },
    seeAllText: { ...typography.label, fontFamily: fontFamilies.medium, color: colors.brand.espresso, textAlign: 'center' },
    // 한줄평 제목 줄 연필 버튼. 아이콘만 보이고 누르는 영역은 hitSlop으로 44dp 이상이다.
    iconAction: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    // 책 정보 줄 저자 아래 공개/비공개 칩. 글자 크기만큼만 차지하고 색이 아니라 글자로 구분한다.
    chip: { alignSelf: 'flex-start', ...typography.caption, color: colors.text.muted, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    // 독후감 상세 본문: Card 안에서 본문보다 조금 크게, 줄 간격은 넉넉하게.
    reportBody: { ...typography.body, fontSize: typography.title.fontSize, lineHeight: (typography.title.fontSize ?? 0) + spacing.md,
        color: colors.brand.espresso },
    // 독후감 전체 목록은 화면 남은 높이를 목록이 쓰고, 행은 감상 화면과 같은 따로 떨어진 흰 카드다.
    list: { flex: 1 },
    listContent: { gap: spacing.sm, paddingBottom: spacing.xl },
});
