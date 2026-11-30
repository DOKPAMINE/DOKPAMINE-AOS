import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { ACTIVE_TIMER_LABELS, type ActiveTimerStatus } from '../domain/activeTimer';
import { colors, radii, spacing, typography } from '../theme';

const ICONS = { reading: 'play', paused: 'pause', finished: 'stop' } as const;

/** #142 S-41·42 읽는 중/쉬는 중 상태 칩. 색만이 아니라 아이콘 모양과 글자로 구분한다. #150 홈 진행 중 타이머 카드도 쓴다. */
export function StatusChip({ status }: { status: ActiveTimerStatus }) {
    const label = ACTIVE_TIMER_LABELS[status];
    return <View accessible accessibilityLabel={`상태 ${label}`} style={styles.chip}>
        <Ionicons name={ICONS[status]} size={typography.caption.fontSize} color={colors.text.muted} accessible={false} />
        <Text style={styles.chipLabel}>{label}</Text>
    </View>;
}

const styles = StyleSheet.create({
    chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.xs,
        borderRadius: radii.pill, backgroundColor: colors.surface.chip },
    chipLabel: { ...typography.caption, color: colors.text.muted },
});
