import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Image, StyleSheet, useWindowDimensions } from 'react-native';

import logo from '../../assets/brand/logo-dokpamine.png';
import { colors, spacing } from '../theme';

const LOGO_RATIO = 1036 / 572;
export const STARTUP_INTRO_MIN_MS = 1200;
export const STARTUP_INTRO_FADE_MS = 300;

/**
 * 앱 시작 때 한 번 보이는 로고 화면입니다. Expo Go에서는 app.json 스플래시가 보이지 않을 수 있어 앱 안에서 그립니다.
 * 최소 시간이 지나고 `ready`(로그인 확인 등 초기화 완료)가 되면 페이드아웃한 뒤 사라지며, 다시 나타나지 않습니다.
 */
export function StartupIntro({ ready, minDurationMs = STARTUP_INTRO_MIN_MS }: { ready: boolean; minDurationMs?: number }) {
    const { width } = useWindowDimensions();
    const [minElapsed, setMinElapsed] = useState(false);
    const [finished, setFinished] = useState(false);
    const [opacity] = useState(() => new Animated.Value(1));

    useEffect(() => {
        const timer = setTimeout(() => setMinElapsed(true), minDurationMs);
        return () => clearTimeout(timer);
    }, [minDurationMs]);

    // 한 번 사라지기 시작하면 초기화 상태가 다시 바뀌어도 되돌리지 않습니다.
    const [leaving, setLeaving] = useState(false);
    if (!leaving && minElapsed && ready) setLeaving(true);
    useEffect(() => {
        if (!leaving) return;
        const animation = Animated.timing(opacity, { toValue: 0, duration: STARTUP_INTRO_FADE_MS, useNativeDriver: true });
        animation.start(({ finished: done }) => { if (done) setFinished(true); });
        return () => animation.stop();
    }, [leaving, opacity]);

    if (finished) return null;

    const logoWidth = width * 0.55;
    return (
        <Animated.View
            testID="startup-intro"
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="독파민 불러오는 중"
            accessibilityState={{ busy: true }}
            pointerEvents={leaving ? 'none' : 'auto'}
            style={[StyleSheet.absoluteFill, styles.container, { opacity }]}
        >
            <Image source={logo} resizeMode="contain" style={{ width: logoWidth, height: logoWidth / LOGO_RATIO }} />
            <ActivityIndicator size="large" color={colors.brand.camel} style={styles.spinner} />
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface.paper,
    },
    spinner: { marginTop: spacing.xl },
});
