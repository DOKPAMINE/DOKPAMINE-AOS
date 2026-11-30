import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

/** #148 추천(좋아요) 하트 크기. 보이는 버튼은 이만큼이고 누르는 영역은 hitSlop으로 44dp 이상이다. */
export const likeIconSize = sizes.icon * 0.75;

/** #156 S-70 랭킹 칩 높이(40dp). 누르는 영역은 위아래 hitSlop을 더해 44dp다. 제목 줄(44dp)보다 낮아 줄 높이를 늘리지 않는다. */
export const rankingChipHeight = sizes.minTouch - spacing.xs;
export const rankingHitSlop = { top: spacing.xs / 2, bottom: spacing.xs / 2, left: 0, right: 0 } as const;
/** #156 S-71 정렬 세그먼트 버튼 높이(28dp, 세그먼트 전체 32dp). 누르는 영역은 위아래 hitSlop을 더해 44dp다. */
export const segmentItemHeight = sizes.minTouch - spacing.lg;
export const segmentHitSlop = { top: spacing.sm, bottom: spacing.sm, left: 0, right: 0 } as const;
/** #156 S-71 책 정보 칩 높이(28dp)와 칩 아이콘 크기(14dp). */
export const infoChipHeight = sizes.minTouch - spacing.lg;
export const infoChipIconSize = spacing.md + spacing.xs / 2;
/** #156 S-70 랭킹 칩 트로피 아이콘 크기(20dp). 큰 글씨 설정만큼 함께 커진다. */
export const rankingIconSize = sizes.icon - spacing.xs;

export const styles = StyleSheet.create({
    section: { gap: spacing.lg },
    heading: { ...typography.title, color: colors.brand.espresso },
    titleSmall: { ...typography.titleSmall, color: colors.brand.espresso },
    body: { ...typography.body, color: colors.brand.espresso },
    muted: { ...typography.bodySmall, color: colors.text.muted },
    // #156 S-70·S-71 검색창: 테두리 없이 sandSoft로 채운 알약(높이 44dp 이상). 큰 글씨에서는 높이가 늘어난다.
    input: {
        ...typography.body, color: colors.brand.espresso, backgroundColor: colors.surface.sandSoft,
        borderRadius: radii.pill, minHeight: sizes.minTouch, paddingVertical: spacing.sm, paddingHorizontal: spacing.md,
    },
    // #156 S-70 제목 아래 설명(작게 muted)과 검색창 묶음.
    intro: { gap: spacing.md },
    // #124 검색창 아래에 안내와 자동완성 목록을 붙여 둔다.
    searchBox: { gap: spacing.xs },
    // #124 S-70 제목 오른쪽 독서왕 랭킹(트로피) 버튼. #156 chip 바탕의 알약 칩(높이 40dp, 좌우 spacing.md)이고, 누르는 영역은 hitSlop으로 44dp 이상이다.
    // 제목이 길거나 글씨가 커지면 제목이 줄바꿈되고 칩은 줄지 않으며, 높이를 고정하지 않아 큰 글씨에서는 칩이 늘어난다.
    rankingButton: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, flexShrink: 0,
        minHeight: rankingChipHeight, paddingHorizontal: spacing.md, backgroundColor: colors.surface.chip, borderRadius: radii.pill,
    },
    rankingText: { ...typography.body, fontFamily: fontFamilies.medium, color: colors.brand.espresso },
    rankingPressed: { opacity: 0.6 },
    searchIcon: { position: 'absolute', top: 0, bottom: 0, left: spacing.md, justifyContent: 'center' },
    // #124 지우기 버튼은 입력칸 오른쪽 안쪽에서 입력칸 높이만큼(52dp 이상) 차지하고 아이콘을 가운데에 둔다. 너비는 화면에서 44dp 이상으로 준다.
    searchClear: {
        position: 'absolute', top: 0, bottom: 0, right: 0, minHeight: sizes.minTouch,
        justifyContent: 'center', alignItems: 'center', borderRadius: radii.pill,
    },
    suggestions: {
        backgroundColor: colors.surface.card, borderWidth: 1, borderColor: colors.line.border,
        borderRadius: radii.button, overflow: 'hidden',
    },
    suggestion: {
        flexDirection: 'row', alignItems: 'center', gap: spacing.md,
        minHeight: sizes.minTouch, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    },
    suggestionDivider: { borderTopWidth: 1, borderTopColor: colors.line.border },
    suggestionPressed: { backgroundColor: colors.surface.chip },
    // #124 자동완성 결과 안내(0권·오류·오프라인)는 목록과 같은 자리·테두리에 글만 둔다.
    suggestionMessage: { minHeight: sizes.minTouch, justifyContent: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    // #124 최근 고른 책: 머리(제목·전체 지우기)와 책 줄(책 버튼·지우기 버튼). 버튼은 모두 44dp 이상이다.
    recentHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingLeft: spacing.md },
    recentAction: { minHeight: sizes.minTouch, justifyContent: 'center', paddingHorizontal: spacing.md },
    recentRow: { flexDirection: 'row', alignItems: 'stretch' },
    recentBook: { flex: 1, minWidth: 0 },
    recentRemove: { minWidth: sizes.minTouch, minHeight: sizes.minTouch, justifyContent: 'center', alignItems: 'center' },
    // #156 S-70 최근 공개 감상 카드 목록(카드 사이 spacing.md)과 카드 안 줄 간격(spacing.sm).
    feedList: { gap: spacing.md },
    feedCard: { gap: spacing.sm },
    nickname: { ...typography.label, color: colors.brand.espresso },
    // #156 카드 머리: 아바타 + 오른쪽 두 줄 묶음(닉네임·칩 / 상대 시간, 세로 가운데). 묶음은 남은 너비만 쓰고 그 안에서 줄바꿈한다.
    authorRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    authorText: { flex: 1, minWidth: 0, justifyContent: 'center' },
    // #156 머리 아랫줄 상대 시간: caption 크기, muted보다 연한 보조 토큰.
    authorTime: { ...typography.caption, color: colors.subtle.text },
    // #156 카드 아래 책 띠: sandSoft 둥근 띠 안에 작은 표지 + 제목(남은 너비, 1줄) + ›.
    feedBook: {
        flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'stretch',
        backgroundColor: colors.surface.sandSoft, borderRadius: radii.button, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    },
    feedBookTitle: { flex: 1, minWidth: 0 },
    // #156 S-71 책 정보 카드: sandSoft 바탕, 왼쪽 큰 표지(옅은 그림자), 오른쪽 제목·저자·칩.
    bookInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, borderRadius: radii.card, backgroundColor: colors.surface.sandSoft },
    bookInfoCover: { borderRadius: radii.small, backgroundColor: colors.surface.card, shadowColor: colors.brand.espresso,
        shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: spacing.xs, elevation: 3 },
    bookInfoText: { flex: 1, minWidth: 0, gap: spacing.xs },
    bookInfoTitle: { ...typography.title, color: colors.brand.espresso },
    bookInfoChips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
    // #156 두 칩은 같은 높이(28dp 이상)·좌우 여백·글자이고 아이콘과 글자를 세로 가운데로 맞춘다.
    infoChip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: infoChipHeight,
        paddingHorizontal: spacing.sm, backgroundColor: colors.surface.card, borderRadius: radii.pill },
    infoChipText: { ...typography.bodySmall, color: colors.text.muted },
    // #156 S-71 "감상" 섹션 제목과 정렬 세그먼트(chip 바탕 알약, 선택 쪽 espresso 바탕 + camel 글자).
    sectionTitle: { ...typography.titleSmall, fontFamily: fontFamilies.bold, color: colors.brand.espresso },
    segment: { flexDirection: 'row', padding: spacing.xs / 2, borderRadius: radii.pill, backgroundColor: colors.surface.chip },
    segmentItem: { minHeight: segmentItemHeight, justifyContent: 'center', alignItems: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill },
    segmentSelected: { backgroundColor: colors.brand.espresso },
    segmentText: { ...typography.caption, color: colors.text.muted },
    segmentSelectedText: { color: colors.brand.camel },
    // #156 S-71 사람 카드 둘째 줄: 감상 1줄(남은 너비) + 오른쪽 하트·합계.
    boxBodyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    boxBody: { ...typography.body, color: colors.brand.espresso, flex: 1, minWidth: 0 },
    rowText: { flex: 1, minWidth: 0, gap: spacing.sm },
    // 좁은 화면이나 큰 글씨에서 정렬 버튼이 "N명의 감상" 아래 줄로 내려가도록 감싼다.
    countRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },

    // #148 추천 버튼: 테두리·바탕 없이 하트 + 작은 개수(muted). 사이 spacing.xs.
    like: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    likePressed: { opacity: 0.6 },
    likeCount: { ...typography.bodySmall, color: colors.text.muted },
    likeText: { ...typography.label, color: colors.brand.espresso },
});
