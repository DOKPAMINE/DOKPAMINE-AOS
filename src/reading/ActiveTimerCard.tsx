import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVE_TIMER_LABELS } from '../domain/activeTimer';
import { readingProgress } from '../domain/readingProgress';
import { LikedCover } from '../my/LikedCover';
import { colors, radii, sizes, spacing, typography } from '../theme';
import type { ActiveReadingView } from './activeReading';

const COVER_WIDTH = 78; // 높이는 LikedCover 비율(1.5)로 약 117이다.
const ROUND_BUTTON = 48;
const DOT = spacing.sm;
const shadow = { shadowColor: colors.brand.espresso, shadowOffset: { width: 0, height: 2 } } as const;

/**
 * #150 S-10 홈 진행 중 타이머 카드. 읽는 중·쉬는 중이면 읽는 중인 책 카드 대신 보인다.
 * "이어서 읽기" 주 버튼은 카드 밖(HomeView)에 두고, 카드 안에는 쉬기·다시 읽기 동그란 버튼만 둔다.
 */
export function ActiveTimerCard({ reading }: { reading: ActiveReadingView }) {
    const { book, status, time } = reading;
    const paused = status === 'paused';
    const label = ACTIVE_TIMER_LABELS[status];
    const { label: pages, ratio } = readingProgress(book.currentPage, book.totalPages);
    return <View testID="active-timer-card" style={styles.card}>
        <View style={styles.top}>
            <View style={styles.coverShadow}>
                <View style={styles.cover}><LikedCover uri={book.coverUrl} width={COVER_WIDTH} /></View>
            </View>
            <View style={styles.info}>
                <View accessible accessibilityLabel={`상태 ${label}`} style={[styles.chip, status === 'reading' ? styles.chipReading : styles.chipIdle]}>
                    <View style={[styles.dot, { backgroundColor: status === 'reading' ? colors.reading.text : colors.text.muted }]} />
                    <Text style={[styles.chipLabel, { color: status === 'reading' ? colors.reading.text : colors.text.muted }]}>{label}</Text>
                </View>
                <Text numberOfLines={2} style={styles.title}>{book.title}</Text>
                <Text numberOfLines={1} style={styles.author}>{book.author}</Text>
                <View accessible accessibilityRole="progressbar" accessibilityLabel="독서 진행" accessibilityValue={{ text: pages }} style={styles.progressRow}>
                    <View style={styles.track}><View style={[styles.fill, { width: `${ratio * 100}%` }]} /></View>
                    <Text style={styles.pages}>{pages}</Text>
                </View>
            </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.bottom}>
            <View style={styles.timeBox}>
                <Text style={styles.timeLabel}>오늘 읽은 시간</Text>
                <Text accessibilityLabel={`독서 시간 ${time}`} numberOfLines={1} adjustsFontSizeToFit style={styles.time}>{time}</Text>
            </View>
            {status !== 'finished' && <Pressable
                accessibilityRole="button"
                accessibilityLabel={paused ? '다시 읽기' : '쉬기'}
                onPress={paused ? reading.resume : reading.pause}
                style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}
            >
                <Ionicons name={paused ? 'play' : 'pause'} size={sizes.icon} color={colors.brand.espresso} accessible={false} />
            </Pressable>}
        </View>
    </View>;
}

const styles = StyleSheet.create({
    card: { backgroundColor: colors.surface.card, borderRadius: radii.card, borderWidth: 1, borderColor: colors.line.border, padding: spacing.xl, gap: spacing.lg,
        ...shadow, shadowOpacity: 0.06, shadowRadius: spacing.md, elevation: 2 },
    top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
    coverShadow: { borderRadius: radii.small, backgroundColor: colors.surface.card, ...shadow, shadowOpacity: 0.12, shadowRadius: spacing.xs, elevation: 3 },
    cover: { borderRadius: radii.small, overflow: 'hidden' },
    info: { flex: 1, minWidth: 0, gap: spacing.sm },
    chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radii.pill },
    chipReading: { backgroundColor: colors.reading.bg },
    chipIdle: { backgroundColor: colors.surface.chip },
    dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
    chipLabel: { ...typography.caption },
    title: { ...typography.titleSmall, color: colors.brand.espresso },
    author: { ...typography.bodySmall, color: colors.text.muted },
    progressRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
    track: { flex: 1, minWidth: sizes.minTouch, height: spacing.xs, borderRadius: radii.pill, backgroundColor: colors.surface.chip, overflow: 'hidden' },
    fill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.brand.camel },
    pages: { ...typography.caption, color: colors.text.muted, fontVariant: ['tabular-nums'] },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line.border },
    bottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    timeBox: { flex: 1, minWidth: 0, gap: spacing.xs },
    timeLabel: { ...typography.bodySmall, color: colors.text.muted },
    time: { ...typography.display, color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    roundButton: { width: ROUND_BUTTON, height: ROUND_BUTTON, borderRadius: ROUND_BUTTON / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: colors.surface.chip, borderWidth: 1, borderColor: colors.brand.sand },
    pressed: { opacity: 0.6 },
});
