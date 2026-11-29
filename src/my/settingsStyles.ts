import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

/**
 * #134 S-81 설정 화면 전용 스타일. 마이(S-80) 공통 스타일은 ./styles에 둔다.
 * 카드는 Card compact(위아래 spacing.xs, 줄 사이 0)를 쓰고 줄 사이를 1dp line.border 구분선으로 나눈다.
 * 줄은 최소 44dp(sizes.minTouch)에 위아래 spacing.xs 여백이다.
 */
export const settingsStyles = StyleSheet.create({
    // 카드 위 작은 묶음 제목(계정·감상 공개·랭킹·권한). 묶음 제목과 카드 사이는 spacing.sm이다.
    group: { gap: spacing.sm },
    groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.xs },
    groupTitle: { ...typography.label, color: colors.text.muted, flexShrink: 1 },
    // 묶음 제목 오른쪽 "시스템 설정 ›" 링크. 보이는 높이는 spacing.xl(24)이고 hitSlop을 더해 누르는 영역은 48dp다.
    headerLink: { minHeight: spacing.xl, minWidth: sizes.minTouch, alignItems: 'flex-end', justifyContent: 'center' },
    headerLinkLabel: { ...typography.label, color: colors.text.muted },
    // 카드 안 한 줄과 줄 사이 구분선.
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md,
        minHeight: sizes.minTouch, paddingVertical: spacing.xs },
    rowLabel: { ...typography.body, color: colors.brand.espresso, flexShrink: 1 },
    divider: { height: 1, backgroundColor: colors.line.border },
    // 줄 아래 붙는 작은 안내(감상 공개 안내, 권한 대체 방법).
    rowNote: { ...typography.bodySmall, color: colors.text.muted, paddingBottom: spacing.sm },
    // 계정 카드의 "아이디 / 닉네임" 줄. 이름 칸은 같은 폭이고 값은 남는 폭에서 줄바꿈한다.
    fieldLabel: { ...typography.bodySmall, color: colors.text.muted, width: spacing.xxl * 2 },
    fieldValue: { ...typography.body, color: colors.brand.espresso, flex: 1 },
    // 닉네임 옆 펜 아이콘 버튼. 아이콘은 작아도 누르는 영역은 44×44dp 이상이다.
    iconButton: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    pressed: { opacity: 0.6 },
    // 닉네임 입력. 라운지 검색창과 같은 테두리·반경이다.
    editor: { gap: spacing.sm, paddingBottom: spacing.md },
    input: { ...typography.body, color: colors.brand.espresso, backgroundColor: colors.surface.card,
        borderWidth: 1, borderColor: colors.line.border, borderRadius: radii.button, minHeight: sizes.minTouch, padding: spacing.md },
    inputInvalid: { borderColor: colors.state.error },
    inputMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
    counter: { ...typography.label, color: colors.text.muted },
    error: { ...typography.bodySmall, color: colors.state.error },
    actions: { flexDirection: 'row', gap: spacing.sm },
    action: { flex: 1 },
    // 감상 공개: 줄 오른쪽 작은 알약 선택 버튼. 바탕 surface.sandSoft, 선택된 칸은 진한 바탕·밝은 굵은 글자다.
    // 칸의 보이는 높이는 spacing.xl(24)이고 위아래 hitSlop spacing.md(12)를 더해 누르는 높이는 48dp다.
    pill: { flexDirection: 'row', padding: spacing.xs, gap: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.surface.sandSoft },
    pillItem: { minHeight: spacing.xl, minWidth: sizes.minTouch, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center',
        borderRadius: radii.pill },
    pillSelected: { backgroundColor: colors.brand.espresso },
    pillLabel: { ...typography.caption, color: colors.brand.espresso, textAlign: 'center' },
    pillLabelSelected: { ...typography.caption, fontFamily: fontFamilies.bold, color: colors.surface.paper, textAlign: 'center' },
    // 권한: 오른쪽 작은 아이콘 + 상태 글자. 아이콘 모양과 글자로 상태를 구분한다.
    permissionStatus: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
    permissionLabel: { ...typography.bodySmall, color: colors.text.muted },
    permissionDenied: { ...typography.bodySmall, color: colors.state.error },
    // 로그아웃은 맨 아래 따로 두고 오류 글자색으로 다른 버튼과 구분한다.
    signOut: { minHeight: sizes.button, minWidth: sizes.minTouch, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        alignItems: 'center', justifyContent: 'center', borderRadius: radii.button, backgroundColor: colors.surface.chip },
    signOutLabel: { ...typography.label, color: colors.state.error, textAlign: 'center' },
    dimmed: { opacity: 0.6 },
});

/** 위아래 hitSlop. 보이는 높이 spacing.xl(24) + 12 + 12 = 48dp. */
export const verticalHitSlop = { top: spacing.md, bottom: spacing.md, left: 0, right: 0 } as const;
