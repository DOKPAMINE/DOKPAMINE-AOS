import { StyleSheet } from 'react-native';
import { colors, radii, sizes, spacing, typography } from '../theme';

/** #148 추천(좋아요) 하트 크기. 보이는 버튼은 이만큼이고 누르는 영역은 hitSlop으로 44dp 이상이다. */
export const likeIconSize = sizes.icon * 0.75;

export const styles = StyleSheet.create({
    section: { gap: spacing.lg },
    heading: { ...typography.title, color: colors.brand.espresso },
    titleSmall: { ...typography.titleSmall, color: colors.brand.espresso },
    body: { ...typography.body, color: colors.brand.espresso },
    muted: { ...typography.bodySmall, color: colors.text.muted },
    input: {
        ...typography.body, color: colors.brand.espresso, backgroundColor: colors.surface.card,
        borderWidth: 1, borderColor: colors.line.border, borderRadius: radii.button,
        minHeight: sizes.button, padding: spacing.md,
    },
    // #124 검색창 아래에 안내와 자동완성 목록을 붙여 둔다.
    searchBox: { gap: spacing.xs },
    // #124 S-70 제목 오른쪽 독서왕 랭킹(트로피) 버튼.
    // 보조 버튼·정렬 칩과 같은 배경(surface.chip)·테두리(line.border)의 알약 모양. 제목이 길거나 글씨가 커지면 제목이 줄바꿈되고 버튼은 줄지 않는다.
    rankingButton: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, flexShrink: 0,
        minWidth: sizes.minTouch, minHeight: sizes.minTouch, paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
        backgroundColor: colors.surface.chip, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.line.border,
    },
    rankingPressed: { opacity: 0.6 },
    searchIcon: { position: 'absolute', top: 0, bottom: 0, left: spacing.md, justifyContent: 'center' },
    // #124 지우기 버튼은 입력칸 오른쪽 안쪽에서 입력칸 높이만큼(52dp 이상) 차지하고 아이콘을 가운데에 둔다. 너비는 화면에서 44dp 이상으로 준다.
    searchClear: {
        position: 'absolute', top: 0, bottom: 0, right: 0, minHeight: sizes.minTouch,
        justifyContent: 'center', alignItems: 'center', borderRadius: radii.button,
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
    // #113 표지 왼쪽·글 오른쪽. 글 칸은 남은 너비만 차지하고 그 안에서 줄바꿈한다.
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    rowText: { flex: 1, minWidth: 0, gap: spacing.sm },
    // #148 S-71 사람 줄 오른쪽 아래의 좋아요 합계(하트 + 숫자).
    boxLikes: { alignSelf: 'flex-end' },
    divider: { height: 1, backgroundColor: colors.line.border },
    // 좁은 화면이나 큰 글씨에서 정렬 버튼이 "N명의 감상" 아래 줄로 내려가도록 감싼다.
    countRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },

    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
        minHeight: sizes.minTouch, paddingHorizontal: spacing.lg, justifyContent: 'center', alignItems: 'center',
        backgroundColor: colors.surface.chip, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.line.border,
    },
    chipSelected: { borderColor: colors.brand.espresso },
    // #148 추천 버튼: 테두리·바탕 없이 하트 + 작은 개수(muted). 사이 spacing.xs.
    like: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    likePressed: { opacity: 0.6 },
    likeCount: { ...typography.bodySmall, color: colors.text.muted },
    likeText: { ...typography.label, color: colors.brand.espresso },
    likeSelectedText: { ...typography.titleSmall },
});
