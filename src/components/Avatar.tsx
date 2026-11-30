import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { avatarInitial } from '../domain/avatarRules';
import { colors, sizes, spacing, typography } from '../theme';

/** #156 아바타 기본 지름(32dp). 큰 글씨 설정만큼 함께 커져 글자가 잘리지 않는다. */
export const AVATAR_SIZE = sizes.minTouch - spacing.md;

/**
 * #156 S-70·S-71 감상 카드 닉네임 왼쪽의 프로필 동그라미. chip 바탕 원 안에 닉네임 첫 글자(medium, muted)를 둔다.
 * 장식이므로 스크린리더는 읽지 않는다(닉네임은 카드 라벨이 읽는다).
 * #157 프로필 사진 기능이 생기면 여기에 사진 주소 prop을 더해, 사진이 있으면 사진을, 없거나 못 불러오면 지금처럼 첫 글자를 보여 준다.
 * #159 S-73 size로 기본 지름을 바꿀 수 있다(랭킹 시상대). 48dp 이상이면 첫 글자도 한 단계 크게 보여 준다.
 * backgroundColor로 원 안쪽 바탕을 theme 토큰 중 다른 색으로 바꿀 수 있다(시상대는 링이 또렷하도록 card).
 */
export function Avatar({ name, size: base = AVATAR_SIZE, backgroundColor, testID = 'avatar' }: {
    name: string; size?: number; backgroundColor?: string; testID?: string;
}) {
    const { fontScale } = useWindowDimensions();
    const size = Math.round(base * Math.max(1, fontScale));
    return (
        <View testID={testID} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, backgroundColor ? { backgroundColor } : null]}>
            <Text testID={`${testID}-initial`} accessible={false} style={[styles.initial, base >= LARGE_AVATAR && styles.initialLarge]}>{avatarInitial(name)}</Text>
        </View>
    );
}

const LARGE_AVATAR = sizes.minTouch + spacing.xs;

const styles = StyleSheet.create({
    circle: { flexShrink: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.chip },
    initial: { ...typography.label, color: colors.text.muted },
    initialLarge: { ...typography.title },
});
