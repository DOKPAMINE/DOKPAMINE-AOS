import type { PropsWithChildren, ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radii, sizes, spacing, typography } from '../theme';

/**
 * action을 주면 제목과 같은 줄 오른쪽에 표시한다. onRefresh를 주면 아래로 당겨 새로고침할 수 있다.
 * 둘 다 주지 않으면 기존 화면과 똑같다.
 * keyboardShouldPersistTaps는 스크롤 영역에 그대로 넘긴다(기본 'never'). #124 키보드가 떠 있을 때 자동완성 목록이
 * 첫 터치에 눌리도록 S-70·S-71은 'handled'를 준다.
 * scroll={false}이면 화면 전체를 스크롤하지 않고 남은 높이를 children에 나눠 준다. 화면 안의 한 영역만
 * 스크롤할 때 쓴다(AOS#126 S-73 랭킹판). 이때 onRefresh·keyboardShouldPersistTaps는 쓰지 않는다.
 * back을 주면 제목 왼쪽에 ‹ 뒤로 버튼(44dp 이상, 버튼 역할·back.label 라벨)을 둔다(#134 S-81). 아이콘은 꾸밈이라 숨긴다.
 */
export function Screen({ title, action, back, refreshing = false, onRefresh, keyboardShouldPersistTaps, scroll = true, children }: PropsWithChildren<{
    title: string; action?: ReactNode; back?: { label: string; onPress: () => void };
    refreshing?: boolean; onRefresh?: () => void;
    keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
    scroll?: boolean;
}>) {
    const heading = (
        <Text accessibilityRole="header" accessibilityLabel={title} style={styles.title}>
            {title}
        </Text>
    );
    const backButton = back && <Pressable accessibilityRole="button" accessibilityLabel={back.label} onPress={back.onPress}
        hitSlop={spacing.xs} style={({ pressed }) => [styles.back, pressed && styles.backPressed]}>
        <Ionicons name="chevron-back" size={sizes.icon} color={colors.brand.espresso} accessible={false} />
    </Pressable>;
    // #138 제목 줄은 back·action 유무와 관계없이 항상 sizes.minTouch 높이이고 제목은 그 줄의 세로 가운데에 온다.
    const top = <View testID="screen-header" style={[styles.header, back ? styles.headerWithBack : null]}>{backButton}{heading}{action}</View>;
    return (
        // 스크롤 없는 화면은 아래 내용이 Android 하단 버튼 바에 가리지 않도록 아래쪽 안전 영역도 비운다.
        <SafeAreaView style={styles.safeArea} edges={scroll ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}>
            {scroll ? <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps={keyboardShouldPersistTaps} refreshControl={onRefresh
                ? <RefreshControl accessibilityLabel={`${title} 새로고침`} refreshing={refreshing} onRefresh={onRefresh}
                    colors={[colors.brand.espresso]} tintColor={colors.brand.espresso} progressBackgroundColor={colors.surface.card} />
                : undefined}>
                {top}
                {children}
            </ScrollView> : <View style={[styles.content, styles.fixed]}>
                {top}
                {children}
            </View>}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.surface.paper },
    // #138 제목 줄은 위쪽 안전 영역 아래 spacing.md만 띄운다. 좌우·아래 여백은 그대로 둔다.
    content: { flexGrow: 1, paddingTop: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg },
    fixed: { flex: 1 },
    title: { ...typography.heading, color: colors.brand.espresso, flex: 1 },
    // 높이를 고정해 버튼(44dp)이 있어도 줄이 높아지지 않는다. 첫 내용과는 content의 gap(spacing.lg)만큼만 띄운다.
    header: { height: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    // 뒤로 버튼은 화면 여백 안쪽 왼쪽 끝에 붙이고 제목과의 간격은 spacing.xs로 좁힌다.
    headerWithBack: { gap: spacing.xs, marginLeft: -spacing.md },
    back: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    backPressed: { opacity: 0.6 },
});
