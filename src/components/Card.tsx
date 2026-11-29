import type { PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radii, spacing } from '../theme';

/**
 * compact를 주면 목록형 카드다(#134 S-81): 위아래 여백을 spacing.xs로 줄이고 줄 사이 간격을 없앤다.
 * 줄 사이는 화면이 구분선으로 나눈다. 주지 않으면 기존 카드와 같다.
 */
export function Card({ children, accessibilityLabel, compact = false }: PropsWithChildren<{ accessibilityLabel?: string; compact?: boolean }>) {
    return (
        <View accessibilityRole="summary" accessibilityLabel={accessibilityLabel} style={[styles.card, compact && styles.compact]}>
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        padding: spacing.lg,
        gap: spacing.md,
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.line.border,
        backgroundColor: colors.surface.card,
    },
    compact: { paddingVertical: spacing.xs, gap: 0 },
});
