import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../components';
import { LikedCover } from '../my/LikedCover';
import { colors, radii, sizes, spacing, typography } from '../theme';
import type { ActiveReadingView } from './activeReading';
import { StatusChip } from './StatusChip';

const COVER_WIDTH = Math.round(sizes.minTouch * 1.5);

/** #150 S-10 홈 진행 중 타이머 카드. 읽는 중·쉬는 중이면 읽는 중인 책 카드와 "독서 시작하기" 대신 보인다. */
export function ActiveTimerCard({ reading }: { reading: ActiveReadingView }) {
    const { book, status, time } = reading;
    const finished = status === 'finished';
    return <View testID="active-timer-card" style={styles.card}>
        <View style={styles.row}>
            <View style={styles.cover}><LikedCover uri={book.coverUrl} width={COVER_WIDTH} /></View>
            <View style={styles.info}>
                <Text style={styles.title}>{book.title}</Text>
                <Text style={styles.author}>{book.author}</Text>
                <Text accessibilityLabel={`독서 시간 ${time}`} style={styles.time}>{time}</Text>
                <View style={styles.chip}><StatusChip status={status} /></View>
            </View>
        </View>
        <View style={styles.actions}>
            <PrimaryButton label={finished ? '기록 저장하기' : '이어서 읽기'} onPress={reading.open} />
            {!finished && <SecondaryButton label={status === 'paused' ? '다시 읽기' : '쉬기'}
                onPress={status === 'paused' ? reading.resume : reading.pause} />}
        </View>
    </View>;
}

const styles = StyleSheet.create({
    card: { backgroundColor: colors.surface.card, borderRadius: radii.card, borderWidth: 1, borderColor: colors.brand.espresso, padding: spacing.lg, gap: spacing.lg },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
    cover: { borderRadius: radii.small, overflow: 'hidden' },
    info: { flex: 1, gap: spacing.xs },
    title: { ...typography.titleSmall, color: colors.brand.espresso },
    author: { ...typography.bodySmall, color: colors.text.muted },
    time: { ...typography.titleLarge, color: colors.brand.espresso, fontVariant: ['tabular-nums'] },
    chip: { alignItems: 'flex-start' },
    actions: { gap: spacing.md },
});
