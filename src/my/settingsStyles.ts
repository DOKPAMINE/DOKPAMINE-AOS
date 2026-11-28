import { StyleSheet } from 'react-native';
import { colors, fontFamilies, radii, sizes, spacing, typography } from '../theme';

/** #134 S-81 설정 화면 전용 스타일. 마이(S-80) 공통 스타일은 ./styles에 둔다. */
export const settingsStyles = StyleSheet.create({
    // 카드 위 작은 묶음 제목(계정·감상 공개·랭킹·권한). 묶음 제목과 카드 사이는 spacing.sm이다.
    group: { gap: spacing.sm },
    groupTitle: { ...typography.label, color: colors.text.muted, paddingHorizontal: spacing.xs },
    // 계정 카드의 "아이디 / 닉네임" 줄. 이름 칸은 같은 폭이고 값은 남는 폭에서 줄바꿈한다.
    field: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.minTouch },
    fieldLabel: { ...typography.bodySmall, color: colors.text.muted, width: spacing.xxl * 2 },
    fieldValue: { ...typography.body, color: colors.brand.espresso, flex: 1 },
    smallButton: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, paddingHorizontal: spacing.md, alignItems: 'center',
        justifyContent: 'center', borderRadius: radii.button, backgroundColor: colors.surface.chip },
    smallButtonLabel: { ...typography.label, color: colors.brand.espresso },
    pressed: { opacity: 0.6 },
    // 닉네임 입력. 라운지 검색창과 같은 테두리·반경이다.
    editor: { gap: spacing.sm },
    input: { ...typography.body, color: colors.brand.espresso, backgroundColor: colors.surface.card,
        borderWidth: 1, borderColor: colors.line.border, borderRadius: radii.button, minHeight: sizes.minTouch, padding: spacing.md },
    inputInvalid: { borderColor: colors.state.error },
    inputMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
    counter: { ...typography.label, color: colors.text.muted },
    error: { ...typography.bodySmall, color: colors.state.error },
    actions: { flexDirection: 'row', gap: spacing.sm },
    action: { flex: 1 },
    // 감상 공개: 좌우로 붙은 같은 폭 두 칸. 선택된 칸은 진한 바탕·밝은 글자에 굵은 글씨로 색 외에도 구분한다.
    segment: { flexDirection: 'row', borderRadius: radii.button, borderWidth: 1, borderColor: colors.line.border, overflow: 'hidden' },
    segmentItem: { flex: 1, minHeight: sizes.minTouch, alignItems: 'center', justifyContent: 'center', padding: spacing.sm,
        backgroundColor: colors.surface.chip },
    segmentDivider: { borderLeftWidth: 1, borderLeftColor: colors.line.border },
    segmentSelected: { backgroundColor: colors.brand.espresso },
    segmentLabel: { ...typography.label, color: colors.brand.espresso, textAlign: 'center' },
    segmentLabelSelected: { ...typography.label, fontFamily: fontFamilies.bold, color: colors.surface.paper },
    // 랭킹: 제목과 스위치를 한 줄에 둔다.
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    switchLabel: { ...typography.body, color: colors.brand.espresso, flex: 1 },
    // 권한: "카메라 ✓ 허용됨" 한 줄과 용도 한 줄.
    permission: { gap: spacing.xs },
    permissionLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
    permissionName: { ...typography.body, color: colors.brand.espresso },
    permissionStatus: { ...typography.label, color: colors.brand.espresso },
    permissionStatusMuted: { ...typography.label, color: colors.text.muted },
    // 권한이 모두 허용됐을 때 카드 맨 아래 작은 글자 링크. 글자는 작아도 누르는 영역은 44dp 이상이다.
    settingsLink: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignSelf: 'flex-start', justifyContent: 'center' },
    settingsLinkLabel: { ...typography.bodySmall, color: colors.text.muted, textDecorationLine: 'underline' },
    // 로그아웃은 맨 아래 따로 두고 오류 글자색으로 다른 버튼과 구분한다.
    signOut: { minHeight: sizes.button, minWidth: sizes.minTouch, paddingHorizontal: spacing.lg, paddingVertical: spacing.md,
        alignItems: 'center', justifyContent: 'center', borderRadius: radii.button, backgroundColor: colors.surface.chip },
    signOutLabel: { ...typography.label, color: colors.state.error, textAlign: 'center' },
    dimmed: { opacity: 0.6 },
    version: { ...typography.footnote, color: colors.text.muted, textAlign: 'center' },
});
