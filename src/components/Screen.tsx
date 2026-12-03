import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radii, sizes, spacing, typography } from '../theme';
import { useTabBottomInset } from './tabBottomInset';

/**
 * action을 주면 제목과 같은 줄 오른쪽에 표시한다. onRefresh를 주면 아래로 당겨 새로고침할 수 있다.
 * 둘 다 주지 않으면 기존 화면과 똑같다.
 * keyboardShouldPersistTaps는 스크롤 영역에 그대로 넘긴다(기본 'never'). #124 키보드가 떠 있을 때 자동완성 목록이
 * 첫 터치에 눌리도록 S-70·S-71은 'handled'를 준다.
 * scroll={false}이면 화면 전체를 스크롤하지 않고 남은 높이를 children에 나눠 준다. 화면 안의 한 영역만
 * 스크롤할 때 쓴다(AOS#126 S-73 랭킹판). 이때 onRefresh·keyboardShouldPersistTaps는 쓰지 않는다.
 * back을 주면 제목 왼쪽에 < 아이콘 하나로 된 뒤로 가기 버튼(44dp 이상, 버튼 역할·"뒤로 가기" 라벨)을 둔다(#134 S-81, #140).
 * #140 back이 있는 화면은 제목 줄을 스크롤 밖에 고정하고 paper 배경으로 채운다. 내용이 바 밑으로 지나갈 때만 아래 선을 보인다.
 * back이 없는 탭 화면은 지금처럼 제목 줄이 내용과 함께 스크롤된다.
 * backDisabled면 뒤로 가기 버튼을 누를 수 없고 비활성 상태를 보조 기술에 전한다(#140 책 등록 저장 중).
 * footer를 주면 스크롤 영역 아래 화면 맨 밑에 고정한다(#146 감상 쓰기 화면 저장 버튼). KeyboardAvoidingView 안에 두면 키보드 위로 올라온다.
 * 이때 아래쪽 안전 영역도 비운다. 주지 않으면 기존 화면과 같다.
 * #177 맨 바깥 칸은 늘 남는 높이를 꽉 채우고(paper) 탭 미니 바 높이(useTabBottomInset)만큼 아래를 비운다.
 * 미니 바가 생기거나 사라지면 이 여백만 바뀌어 안쪽이 다시 배치되고, 높이를 재는 화면(책장)도 다시 잰다.
 */
export function Screen({ title, action, back, backDisabled = false, refreshing = false, onRefresh, keyboardShouldPersistTaps, scroll = true, footer, children }: PropsWithChildren<{
    title: string; action?: ReactNode; back?: () => void; backDisabled?: boolean; footer?: ReactNode;
    refreshing?: boolean; onRefresh?: () => void;
    keyboardShouldPersistTaps?: ScrollViewProps['keyboardShouldPersistTaps'];
    scroll?: boolean;
}>) {
    const heading = (
        <Text accessibilityRole="header" accessibilityLabel={title} style={styles.title}>
            {title}
        </Text>
    );
    const [scrolled, setScrolled] = useState(false);
    const bottomInset = useTabBottomInset();
    const backButton = back && <Pressable accessibilityRole="button" accessibilityLabel="뒤로 가기" onPress={back}
        disabled={backDisabled} accessibilityState={{ disabled: backDisabled }}
        hitSlop={spacing.xs} style={({ pressed }) => [styles.back, (pressed || backDisabled) && styles.backPressed]}>
        <Ionicons name="chevron-back" size={sizes.icon} color={colors.brand.espresso} accessible={false} />
    </Pressable>;
    // #138 제목 줄은 back·action 유무와 관계없이 항상 sizes.minTouch 높이이고 제목은 그 줄의 세로 가운데에 온다.
    const top = <View testID="screen-header" style={[styles.header, back ? styles.headerWithBack : null]}>{backButton}{heading}{action}</View>;
    // #140 back이 있으면 제목 줄을 스크롤 영역 밖 위쪽에 고정한다.
    const pinned = Boolean(back);
    const bar = pinned && <View testID="screen-bar" style={[styles.bar, scrolled && scroll ? styles.barScrolled : null]}>{top}</View>;
    return (
        // 스크롤 없는 화면은 아래 내용이 Android 하단 버튼 바에 가리지 않도록 아래쪽 안전 영역도 비운다.
        <View testID="screen-root" style={[styles.root, { paddingBottom: bottomInset }]}>
            <SafeAreaView style={styles.safeArea} edges={scroll && !footer ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}>
                {bar}
                {scroll ? <ScrollView contentContainerStyle={[styles.content, pinned && styles.contentBelowBar]} keyboardShouldPersistTaps={keyboardShouldPersistTaps}
                    onScroll={pinned ? event => setScrolled(event.nativeEvent.contentOffset.y > 0) : undefined} scrollEventThrottle={pinned ? 16 : undefined}
                    refreshControl={onRefresh
                    ? <RefreshControl accessibilityLabel={`${title} 새로고침`} refreshing={refreshing} onRefresh={onRefresh}
                        colors={[colors.brand.espresso]} tintColor={colors.brand.espresso} progressBackgroundColor={colors.surface.card} />
                    : undefined}>
                    {!pinned && top}
                    {children}
                </ScrollView> : <View style={[styles.content, styles.fixed, pinned && styles.contentBelowBar]}>
                    {!pinned && top}
                    {children}
                </View>}
                {footer && <View testID="screen-footer" style={styles.footer}>{footer}</View>}
            </SafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.surface.paper },
    safeArea: { flex: 1, backgroundColor: colors.surface.paper },
    // #138 제목 줄은 위쪽 안전 영역 아래 spacing.md만 띄운다. 좌우·아래 여백은 그대로 둔다.
    content: { flexGrow: 1, paddingTop: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg },
    fixed: { flex: 1 },
    // #140 고정 제목 줄. 스크롤 화면과 같은 위치·여백에 두고, 아래 선 자리는 늘 비워 둬 선이 생겨도 높이가 바뀌지 않는다.
    bar: { paddingTop: spacing.md, paddingHorizontal: spacing.xl, backgroundColor: colors.surface.paper,
        borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.surface.paper },
    barScrolled: { borderBottomColor: colors.line.border },
    // 제목 줄과 첫 내용 사이는 스크롤 화면과 같이 spacing.lg다.
    contentBelowBar: { paddingTop: spacing.lg },
    title: { ...typography.heading, color: colors.brand.espresso, flex: 1 },
    // 높이를 고정해 버튼(44dp)이 있어도 줄이 높아지지 않는다. 첫 내용과는 content의 gap(spacing.lg)만큼만 띄운다.
    header: { height: sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    // 뒤로 버튼은 화면 여백 안쪽 왼쪽 끝에 붙이고 제목과의 간격은 spacing.xs로 좁힌다.
    headerWithBack: { gap: spacing.xs, marginLeft: -spacing.md },
    back: { minHeight: sizes.minTouch, minWidth: sizes.minTouch, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
    backPressed: { opacity: 0.6 },
    // #146 화면 맨 밑에 고정한 버튼 줄. 내용과 같은 좌우 여백이다.
    footer: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, backgroundColor: colors.surface.paper,
        borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line.border },
});
