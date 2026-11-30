import { Ionicons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVE_TIMER_LABELS, showsTimerMiniBar } from '../domain/activeTimer';
import { LikedCover } from '../my/LikedCover';
import { colors, radii, sizes, spacing, typography } from '../theme';
import { useActiveReading } from './activeReading';

const COVER_WIDTH = Math.round(sizes.minTouch * 0.75);

/**
 * #150 S-41·S-42 진행 중 타이머 미니 바. 하단 탭 바 바로 위(같은 영역)에 두어 탭 화면 높이가 그만큼 줄고,
 * 화면 맨 아래 내용이 바에 가리지 않는다. 진행 중 타이머가 없거나 홈·타이머 화면이면 그리지 않는다.
 */
export function TimerMiniBar() {
    const visible = showsTimerMiniBar(usePathname());
    const reading = useActiveReading(visible);
    if (!visible || !reading) return null;
    const { book, status, time } = reading;
    const label = ACTIVE_TIMER_LABELS[status];
    const paused = status === 'paused';
    return <View testID="timer-mini-bar" style={styles.wrap}>
        <View style={styles.bar}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${book.title}, ${label}, ${time}`} accessibilityHint="타이머 화면을 열어요"
                onPress={reading.open} style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
                <View style={styles.cover}><LikedCover uri={book.coverUrl} width={COVER_WIDTH} /></View>
                <View style={styles.text}>
                    <Text numberOfLines={1} style={styles.title}>{book.title}</Text>
                    <View style={styles.meta}>
                        <Text style={styles.status}>{label}</Text>
                        <Text style={styles.time}>{time}</Text>
                    </View>
                </View>
            </Pressable>
            {/* 마치고 저장 전인 타이머는 쉬기·다시 읽기 대신 바를 눌러 저장한다. */}
            {status !== 'finished' && <Pressable accessibilityRole="button" accessibilityLabel={paused ? '다시 읽기' : '쉬기'}
                onPress={paused ? reading.resume : reading.pause} hitSlop={spacing.xs}
                style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
                <Ionicons name={paused ? 'play' : 'pause'} size={sizes.icon} color={colors.surface.paper} accessible={false} />
            </Pressable>}
        </View>
    </View>;
}

const styles = StyleSheet.create({
    // 바 둘레는 화면 배경과 같은 색이라 화면 맨 아래와 바 사이에 여백이 생긴다.
    wrap: { backgroundColor: colors.surface.paper, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm },
    bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.brand.espresso, borderRadius: radii.card,
        paddingLeft: spacing.sm, paddingRight: spacing.xs, paddingVertical: spacing.xs, elevation: spacing.xs,
        shadowColor: colors.brand.espresso, shadowOpacity: 0.15, shadowRadius: spacing.sm, shadowOffset: { width: 0, height: spacing.xs } },
    main: { flex: 1, minHeight: sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.button },
    cover: { borderRadius: radii.small, overflow: 'hidden' },
    text: { flex: 1, gap: spacing.xs },
    title: { ...typography.label, color: colors.surface.paper },
    meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm },
    status: { ...typography.caption, color: colors.brand.camel },
    time: { ...typography.caption, color: colors.brand.camel, fontVariant: ['tabular-nums'] },
    toggle: { minWidth: sizes.minTouch, minHeight: sizes.minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    pressed: { opacity: 0.6 },
});
