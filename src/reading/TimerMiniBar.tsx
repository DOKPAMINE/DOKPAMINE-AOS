import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ACTIVE_TIMER_LABELS, showsTimerMiniBar } from '../domain/activeTimer';
import { LikedCover } from '../my/LikedCover';
import { colors, radii, sizes, spacing, typography } from '../theme';
import { useActiveReading, type ActiveReadingView } from './activeReading';

const COVER_WIDTH = Math.round(sizes.minTouch * 0.75);

/**
 * #150 S-41·S-42 진행 중 타이머 미니 바. 하단 탭 바 바로 위(같은 영역)에 두어 탭 화면 높이가 그만큼 줄고,
 * 화면 맨 아래 내용이 바에 가리지 않는다. 진행 중 타이머가 없거나 홈 탭이면 감싸는 칸까지 아무것도 그리지 않는다.
 * tabName은 하단 탭에서 선택된 탭 이름이다.
 *
 * #175 타이머 화면처럼 탭 위에 다른 화면이 덮여 있는 동안(탭이 포커스를 잃은 동안)에는 바를 넣거나 빼지 않고
 * 마지막 모습을 그대로 둔다. 가려진 동안 바가 빠져 탭 화면 높이가 바뀌면 iPhone에서 돌아왔을 때 탭 화면이
 * 이전 높이로 남아 바 높이만큼 빈 칸이 보였다. 탭으로 돌아오는 순간 같은 상태 소스(useActiveReading)로 다시 맞춘다.
 *
 * #177 바는 탭 화면 영역을 줄이지 않고 탭 바 바로 위(bottom)에 겹쳐 띄운다. 그려진 높이를 onHeight로 알리고(없으면 0)
 * 탭 레이아웃이 그 값을 모든 탭의 공통 Screen 아래 여백으로 넘긴다. 그래서 바가 생기거나 사라져도 탭 화면 영역의 크기는
 * 그대로라 가려져 있던 탭 화면이 이전 높이로 남지 않고, 안쪽만 다시 배치된다.
 */
export function TimerMiniBar({ tabName, bottom, onHeight }: { tabName: string; bottom: number; onHeight: (height: number) => void }) {
    const tabsFocused = useIsFocused();
    const visible = showsTimerMiniBar(tabName);
    const reading = useActiveReading(visible && tabsFocused);
    const current = visible ? reading : null;
    const shown = useRef(current);
    // eslint-disable-next-line react-hooks/refs -- 가려진 동안 마지막 모습을 유지하려고 포커스가 있을 때의 값을 그린 그대로 기억한다.
    if (tabsFocused) shown.current = current;
    // eslint-disable-next-line react-hooks/refs
    const view = shown.current;
    return view && <MiniBar reading={view} bottom={bottom} onHeight={onHeight} />;
}

function MiniBar({ reading, bottom, onHeight }: { reading: ActiveReadingView; bottom: number; onHeight: (height: number) => void }) {
    const { book, status, time } = reading;
    const label = ACTIVE_TIMER_LABELS[status];
    const paused = status === 'paused';
    // #177 바가 빠지면 높이를 0으로 알려 탭 화면 아래 여백도 없앤다.
    useEffect(() => () => onHeight(0), [onHeight]);
    return <View testID="timer-mini-bar" style={[styles.wrap, { bottom }]} onLayout={event => onHeight(event.nativeEvent.layout.height)}>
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
    // 바 둘레는 화면 배경과 같은 색이라 화면 맨 아래와 바 사이에 여백이 생긴다. #177 탭 화면 위에 겹쳐 띄운다.
    wrap: { position: 'absolute', left: 0, right: 0, backgroundColor: colors.surface.paper, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.sm },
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
