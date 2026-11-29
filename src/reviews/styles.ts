import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

// #146 독후감 노트(NotePaper) 글자: 본문(16)과 제목(18) 사이 크기, 줄 간격은 넉넉하게(글자 + spacing.md). 가로줄도 이 간격으로 긋는다.
export const noteFontSize = ((typography.body.fontSize ?? 0) + (typography.title.fontSize ?? 0)) / 2;
export const noteLineHeight = noteFontSize + spacing.md;
// 노트 종이 안쪽 여백(세로 여백선 없이 사방 spacing.lg)과 최소 높이(줄 10칸, 약 300).
export const notePadding = { top: spacing.lg, bottom: spacing.lg, left: spacing.lg, right: spacing.lg } as const;
export const noteMinHeight = noteLineHeight * 10;
// 한줄평 입력칸은 1줄 높이에서 시작해 3줄까지 늘어난다.
const oneLineLineHeight = typography.body.lineHeight ?? 0;

export const reviewStyles = StyleSheet.create({
    container: { flex: 1 },
    section: { gap: spacing.sm },
    heading: { ...typography.title, color: colors.brand.espresso },
    body: { ...typography.body, color: colors.brand.espresso },
    label: { ...typography.label, color: colors.brand.espresso },
    meta: { ...typography.bodySmall, color: colors.text.muted },
    error: { ...typography.bodySmall, color: colors.state.error },
    pressed: { backgroundColor: colors.surface.sandSoft },
    dimmed: { opacity: 0.6 },
    // #146 S-50 맨 위 책 정보 한 줄: 작은 표지 + 제목·저자. 큰 글자에서는 제목이 여러 줄로 늘어난다.
    bookRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    // 표지 둥근 모서리와 얇은 테두리. 사진이 모서리 밖으로 나오지 않게 자른다.
    cover: { borderRadius: radii.small, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line.border, overflow: 'hidden' },
    bookText: { flex: 1, minWidth: 0, gap: spacing.xs },
    bookTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso },
    // #148 라운지 다른 사람 감상의 작성자 닉네임: 저자(muted)와 구분되게 espresso label.
    byline: { ...typography.label, color: colors.brand.espresso },
    // 섹션 제목 줄: 왼쪽 굵은 제목(독후감은 옆에 muted 개수), 오른쪽 action. action이 없어도 같은 높이(minTouch)이고,
    // 큰 글자로 줄이 모자라면 action이 다음 줄로 내려간다. flexWrap 줄도 세로 가운데에 둔다(alignContent).
    sectionHeader: { minHeight: sizes.minTouch, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center',
        justifyContent: 'space-between', columnGap: spacing.sm },
    sectionTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, flexShrink: 1 },
    sectionTitle: { ...typography.title, fontFamily: fontFamilies.bold, color: colors.brand.espresso, flexShrink: 1 },
    sectionCount: { ...typography.label, color: colors.text.muted },
    // 아이콘 + 글자 한 버튼(예: 연필 + "수정"). 사이 spacing.xs, 누르는 영역 44dp 이상.
    headerAction: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
        gap: spacing.xs, paddingHorizontal: spacing.xs, borderRadius: radii.button },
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
    oneLineContent: { gap: spacing.xs },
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
    reportNumber: { ...typography.titleSmall, fontFamily: fontFamilies.bold, color: colors.brand.espresso, flexShrink: 1 },
    reportText: { gap: spacing.xs },
    // #148 제목 옆 칩(예: "내 감상"). 큰 글자로 줄이 모자라면 칩이 다음 줄로 내려간다.
    reportTitleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, rowGap: spacing.xs },
    // #148 카드 왼쪽(표지)·오른쪽 아래(하트·좋아요) 칸이 있으면 가로로 놓고, 글 칸이 남은 너비를 쓰며 그 안에서 줄바꿈한다.
    reportRowSide: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
    reportTextSide: { flex: 1, minWidth: 0, alignSelf: 'center' },
    // #148 좋아요처럼 따로 누르는 버튼이 있으면 카드 글 칸만 누르는 영역이다(안쪽 여백은 글 칸과 버튼 칸이 나눠 갖는다).
    reportRowSplit: { padding: 0, gap: 0 },
    reportPress: { flex: 1, minWidth: 0, minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.md,
        padding: spacing.md, borderRadius: radii.card },
    reportSide: { paddingRight: spacing.md, paddingBottom: spacing.md, paddingLeft: spacing.xs },
    // "전체 보기 (N) ›": 마지막 카드 아래 가운데, 글자 크기만큼의 알약(좌우 spacing.md). 누르는 영역(seeAllTouch)은 44dp 이상이다.
    seeAllTouch: { alignSelf: 'center', minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center' },
    // 알약은 sandSoft 바탕에 sand 테두리, 글자·아이콘은 espresso(medium)로 잘 보이게 한다.
    seeAll: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs,
        paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.brand.sand, backgroundColor: colors.surface.sandSoft },
    seeAllText: { ...typography.label, fontFamily: fontFamilies.medium, color: colors.brand.espresso, textAlign: 'center' },
    // 제목 줄 아이콘 버튼(연필·휴지통). 아이콘만 보이고 누르는 영역은 hitSlop으로 44dp 이상이다. 두 개면 사이 spacing.sm.
    iconAction: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    iconActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    // 동그란 배경 아이콘: 지름 36(minTouch - spacing.sm) chip 원. 제목 줄 높이(44)를 키우지 않는다.
    roundIcon: { width: sizes.minTouch - spacing.sm, height: sizes.minTouch - spacing.sm, backgroundColor: colors.surface.chip },
    rowTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
    // 책 정보 줄 저자 아래 공개/비공개 칩. 글자 크기만큼만 차지하고 색이 아니라 글자로 구분한다.
    chip: { alignSelf: 'flex-start', ...typography.caption, color: colors.text.muted, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    // #146 줄 노트(NotePaper): 앞 종이 한 장(card 바탕, sand 테두리, radii.small, 옅은 그림자)과 뒤 종이 한 장(chip 바탕, sand 테두리)을
    // 약 2도 돌리고 오른쪽 아래로 어긋나게 깔아 가장자리가 살짝 보이게 한다. 돌린 뒤 종이가 화면 밖으로 넘치지 않게 바깥 여백을 둔다.
    noteStack: { marginTop: spacing.xs, marginLeft: spacing.xs, marginRight: spacing.md, marginBottom: spacing.md },
    noteSheet: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radii.small,
        borderWidth: StyleSheet.hairlineWidth, borderColor: colors.brand.sand, backgroundColor: colors.surface.chip,
        transform: [{ translateX: spacing.xs }, { translateY: spacing.xs }, { rotate: '2deg' }] },
    notePaper: { borderRadius: radii.small, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.brand.sand,
        backgroundColor: colors.surface.card, shadowColor: colors.brand.espresso, shadowOpacity: 0.08,
        shadowRadius: spacing.xs, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
    // 가로줄은 sand보다 연한 line.border, 1pt. 세로선은 없다.
    noteLine: { position: 'absolute', left: spacing.lg, right: spacing.lg, height: 1, backgroundColor: colors.line.border },
    noteContent: { flexGrow: 1, gap: spacing.sm, paddingTop: notePadding.top, paddingBottom: notePadding.bottom,
        paddingLeft: notePadding.left, paddingRight: notePadding.right },
    noteText: { ...typography.body, fontSize: noteFontSize, lineHeight: noteLineHeight, color: colors.brand.espresso },
    // 독후감 입력칸: 노트 글자와 같고, 줄과 맞도록 안쪽 여백 없이 위에서부터 쓴다.
    noteInput: { ...typography.body, fontSize: noteFontSize, lineHeight: noteLineHeight, color: colors.brand.espresso,
        flexGrow: 1, padding: 0, textAlignVertical: 'top', includeFontPadding: false },
    // 한줄평 입력칸: 흰 바탕, sand 테두리, 안쪽 spacing.md. 1~3줄 높이.
    oneLineBox: { gap: spacing.xs, padding: spacing.md, borderRadius: radii.card, borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.brand.sand, backgroundColor: colors.surface.card },
    oneLineInput: { ...typography.body, color: colors.brand.espresso, padding: 0, textAlignVertical: 'top', includeFontPadding: false,
        minHeight: oneLineLineHeight, maxHeight: oneLineLineHeight * 3 },
    // 글자 수: 입력칸 안 오른쪽 아래, 작게 muted. 넘치면 error 색.
    count: { ...typography.bodySmall, color: colors.text.muted, alignSelf: 'flex-end' },
    countOver: { color: colors.state.error },
    // 공개 안내: 아이콘 + 한 줄, 작게 muted. 큰 글자에서는 줄바꿈된다.
    visibilityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    visibilityText: { ...typography.bodySmall, color: colors.text.muted, flexShrink: 1 },
    // 독후감 전체 목록은 화면 남은 높이를 목록이 쓰고, 행은 감상 화면과 같은 따로 떨어진 흰 카드다.
    list: { flex: 1 },
    listContent: { gap: spacing.sm, paddingBottom: spacing.xl },
});
