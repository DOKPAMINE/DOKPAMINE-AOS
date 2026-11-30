import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { reviewStyles as styles } from './styles';

/**
 * #146 S-50 · #148 S-72·S-76: 한줄평 인용 카드. sandSoft 바탕에 왼쪽 camel 세로 줄, camel 큰 따옴표 뒤에 문장(medium).
 * - onPress가 있으면 카드 전체가 눌린다(내 감상: S-51 수정). lockedReason이 있으면 누를 수 없고 이유를 함께 알린다.
 * - onPress가 없으면 읽기만 한다(삭제된 책·다른 사람 감상).
 * - accessory는 문장 오른쪽 아래의 따로 누르는 버튼이다(다른 사람 감상의 좋아요).
 */
export function OneLineCard({ text, pending = false, onPress, lockedReason, accessory, testID = 'one-line-card' }: {
    text: string; pending?: boolean; onPress?: () => void; lockedReason?: string; accessory?: ReactNode; testID?: string;
}) {
    const content = <View style={[styles.oneLineContent, accessory ? styles.reportTextSide : null]}>
        <View style={styles.quoteRow}>
            <Text accessible={false} style={styles.quoteMark}>{'“'}</Text>
            <Text style={styles.oneLine}>{text}</Text>
        </View>
        {pending && <Text style={styles.meta}>기기에 저장됨 · 동기화 대기</Text>}
    </View>;
    if (!onPress) {
        return <View testID={testID} style={[styles.oneLineCard, accessory ? styles.reportRowSide : null]}>
            {content}
            {accessory}
        </View>;
    }
    const disabled = lockedReason !== undefined;
    return <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`한줄평, ${text}`}
        accessibilityHint={lockedReason ?? '누르면 한줄평을 고칠 수 있어요.'}
        accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [styles.oneLineCard, pressed && styles.oneLinePressed, disabled && styles.dimmed]}>
        {content}
    </Pressable>;
}
