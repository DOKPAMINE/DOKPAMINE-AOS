import { Alert } from 'react-native';

/** #91 S-50: 삭제는 되돌릴 수 없으므로 한 번 확인한다. */
export function confirmDelete(onConfirm: () => void) {
    Alert.alert('삭제할까요?', '되돌릴 수 없어요.', [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: onConfirm },
    ]);
}
