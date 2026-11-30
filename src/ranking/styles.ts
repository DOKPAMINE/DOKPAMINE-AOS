import { StyleSheet } from 'react-native';
import type { PodiumMedal } from '../domain/rankingView';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

// S-73 · #159 시상대 치수. 아바타 지름은 공통 Avatar가 큰 글씨 배율만큼 함께 키운다.
export const podiumAvatarSize = { first: sizes.button + spacing.sm, other: sizes.minTouch + spacing.xs } as const; // 60 · 48
export const ringWidth = 3; // 금·은·동 테두리 링 두께
const badgeSize = spacing.xl - spacing.xs; // 순위 숫자 배지 최소 지름(20)
export const crownSize = sizes.icon;
// 받침 최소 높이: 가운데 1위가 가장 높고, 2위·3위 순이다. 큰 글씨에서는 글자에 맞춰 더 늘어난다.
export const pedestalMinHeight: Record<PodiumMedal, number> = {
    gold: sizes.button + spacing.xl - spacing.xs / 2, // 74
    silver: sizes.button + spacing.sm - spacing.xs / 2, // 58
    bronze: sizes.minTouch + spacing.xs, // 48
};

export const styles = StyleSheet.create({
    body: { ...typography.body, color: colors.brand.espresso }, // S-74·S-75 참여 화면 본문
    pressed: { opacity: 0.6 },
    // 제목 바로 아래 기간 줄. Screen의 내용 간격(spacing.lg)을 조금 당겨 제목에 붙인다.
    meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: -spacing.md },
    period: { ...typography.bodySmall, color: colors.text.muted, flexShrink: 1 },
    info: { minWidth: sizes.minTouch, minHeight: sizes.minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    // 캘린더(S-60)와 같은 알약 세그먼트. 높이를 고정하지 않아 큰 글자에서는 줄바꿈된다.
    segments: { flexDirection: 'row', gap: spacing.xs, padding: spacing.xs, backgroundColor: colors.surface.chip, borderRadius: radii.pill },
    segment: { flex: 1, flexBasis: 0, minHeight: sizes.minTouch, alignItems: 'center', justifyContent: 'center',
        paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.pill },
    segmentSelected: { backgroundColor: colors.brand.espresso },
    segmentText: { ...typography.label, color: colors.brand.espresso, textAlign: 'center' },
    segmentTextSelected: { fontFamily: fontFamilies.bold, color: colors.brand.camel },
    listScroll: { flex: 1 },
    // 목록 맨 아래가 내 순위 바에 붙지 않도록 아래 여백을 둔다.
    list: { flexGrow: 1, gap: spacing.md, paddingBottom: spacing.lg },
    // 시상대: sandSoft 카드 안에 2위·1위·3위 받침을 아래로 맞춰 세운다.
    // 받침 아래와 카드 아래 사이에 spacing.lg를 둬서 받침이 카드 끝에 잘려 보이지 않는다.
    podium: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.lg, paddingHorizontal: spacing.md,
        borderRadius: radii.card, backgroundColor: colors.surface.sandSoft },
    place: { flex: 1, flexBasis: 0, alignItems: 'center' },
    crown: { marginBottom: -spacing.xs },
    ring: { borderWidth: ringWidth, borderRadius: radii.pill * 4 },
    // 빈 자리: 글자 없는 흐린 원(연한 점선 테두리)
    emptyAvatar: { borderWidth: ringWidth, borderStyle: 'dashed', borderColor: colors.brand.sand, backgroundColor: colors.surface.chip },
    emptyText: { ...typography.caption, fontFamily: fontFamilies.regular, color: colors.text.muted, textAlign: 'center' },
    badge: { position: 'absolute', right: -spacing.xs, bottom: -spacing.xs, minWidth: badgeSize, minHeight: badgeSize,
        paddingHorizontal: spacing.xs, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill,
        borderWidth: 2, borderColor: colors.surface.sandSoft },
    badgeText: { ...typography.caption, fontFamily: fontFamilies.bold, color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    pedestal: { alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', gap: spacing.xs / 2, marginTop: spacing.sm,
        paddingVertical: spacing.xs, paddingHorizontal: spacing.xs, borderRadius: radii.button },
    podiumName: { ...typography.label, color: colors.brand.espresso, textAlign: 'center' },
    podiumTime: { ...typography.caption, fontFamily: fontFamilies.regular, color: colors.text.muted, textAlign: 'center', fontVariant: ['tabular-nums'] },
    // 4위부터: 흰 카드 하나 안의 행들. 행 사이는 얇은 구분선이다.
    rows: { overflow: 'hidden', borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border, backgroundColor: colors.surface.card },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.button,
        paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line.border },
    rowMine: { backgroundColor: colors.surface.sandSoft },
    rowRank: { ...typography.label, minWidth: spacing.xl + spacing.xs, color: colors.text.muted, textAlign: 'center', fontVariant: ['tabular-nums'] },
    rowNameBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    rowName: { ...typography.body, flexShrink: 1, color: colors.brand.espresso },
    // 공통 Chip은 alignSelf: flex-start라, 칩 크기 그대로 감싸서 묶음 안에서 세로 가운데에 둔다.
    rowChip: { flexShrink: 0, justifyContent: 'center' },
    rowNameMine: { fontFamily: fontFamilies.medium },
    rowTime: { ...typography.bodySmall, flexShrink: 0, color: colors.text.muted, fontVariant: ['tabular-nums'] },
    // 화면 아래 고정된 내 순위 바
    bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.button + spacing.lg,
        paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radii.card, backgroundColor: colors.brand.espresso },
    barRank: { ...typography.heading, color: colors.brand.camel, fontVariant: ['tabular-nums'] },
    barWho: { flex: 1, gap: spacing.xs / 2 },
    barName: { ...typography.titleSmall, color: colors.surface.card },
    barCaption: { ...typography.caption, fontFamily: fontFamilies.regular, color: colors.brand.sand },
    barTime: { ...typography.titleSmall, flexShrink: 0, color: colors.brand.camel, fontVariant: ['tabular-nums'] },
    notice: { minHeight: sizes.button, justifyContent: 'center', padding: spacing.md,
        borderRadius: radii.button, borderWidth: 1, borderColor: colors.line.border, backgroundColor: colors.surface.sandSoft },
    noticeText: { ...typography.bodySmall, color: colors.brand.espresso },
});

// 받침 베이지: 1위가 가장 진하다.
export const pedestalColors: Record<PodiumMedal, string> = {
    gold: colors.brand.sand,
    silver: colors.rank.standSilver,
    bronze: colors.rank.standBronze,
};

export const medalColors: Record<PodiumMedal, string> = {
    gold: colors.rank.gold,
    silver: colors.rank.silver,
    bronze: colors.rank.bronze,
};
