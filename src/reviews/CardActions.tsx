import { Alert, Pressable, Text } from 'react-native';
import { reviewStyles as styles } from './styles';

/**
 * #146 S-51·독후감 상세 맨 아래의 삭제 글자 버튼. error 색 글자에 "삭제" 글자를 함께 써 색만으로 구분하지 않는다.
 * 누르는 영역은 44dp 이상이다.
 */
export function DeleteTextButton({ label, text = '삭제', onPress }: { label: string; text?: string; onPress: () => void }) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
        style={({ pressed }) => [styles.deleteButton, pressed && styles.dimmed]}>
        <Text style={styles.deleteText}>{text}</Text>
    </Pressable>;
}

/** #91 S-50: 삭제는 되돌릴 수 없으므로 한 번 확인한다. */
export function confirmDelete(onConfirm: () => void) {
    Alert.alert('삭제할까요?', '되돌릴 수 없어요.', [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: onConfirm },
    ]);
}
