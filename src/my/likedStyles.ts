import { StyleSheet } from 'react-native';
import { colors, radii, sizes, spacing, typography } from '../theme';

/** #132 FR-09 S-80 좋아요한 감상 미리보기 칸과 S-80 하위 좋아요한 감상 목록. 색·글자·간격은 토큰만 쓴다. */
export const likedStyles = StyleSheet.create({
    // 미리보기 칸 제목 오른쪽 "전체 보기 >". 누르는 영역은 44dp 이상이다.
    seeAll: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end',
        paddingLeft: spacing.sm, borderRadius: radii.button },
    seeAllText: { ...typography.label, color: colors.text.muted },
    pressed: { opacity: 0.6 },
    previewList: { gap: spacing.sm },
    // 전체 목록: 화면 남은 높이를 목록이 쓴다.
    list: { flex: 1 },
    listContent: { gap: spacing.xl, paddingBottom: spacing.xl },
    // #148 책 묶음: 바깥 카드 없이 책 정보 줄 아래 사람 카드 묶음(ReportGroup).
    group: { gap: spacing.md },
    restart: { gap: spacing.sm },
});
