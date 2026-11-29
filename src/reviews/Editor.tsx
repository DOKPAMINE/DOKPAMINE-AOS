import { useEffect, useState } from 'react';
import { router, usePreventRemove } from 'expo-router';
import { Alert, Platform, Text, TextInput, View } from 'react-native';
import { colors } from '../theme';
import { reviewStyles as styles } from './styles';

/**
 * D-03: 제목 줄 < 버튼(#140)·Android 뒤로 가기·iOS 밀어서 뒤로 가기를 동일한 확인으로 처리한다.
 * 닫거나 저장하면 감상 화면(S-50)으로 돌아간다. #146 returnToOpener면 연 화면(독후감 상세)으로 돌아가고, 바로 열렸으면 감상 화면으로 간다.
 */
export function useEditorExit(bookId: string, dirty: boolean, saved: boolean, returnToOpener = false) {
    const [discarded, setDiscarded] = useState(false);
    usePreventRemove(dirty && !saved && !discarded, ({ repeat }) => {
        Alert.alert('작성 중인 감상을 닫을까요?', '저장하지 않은 내용은 사라져요.', [
            { text: '계속 작성', style: 'cancel' },
            { text: '닫기', style: 'destructive', onPress: () => { setDiscarded(true); repeat(); } },
        ]);
    });
    const close = () => {
        if (returnToOpener && router.canGoBack()) router.back();
        else router.dismissTo({ pathname: '/book/[id]/review', params: { id: bookId } });
    };
    useEffect(() => {
        if (!saved) return;
        if (returnToOpener && router.canGoBack()) router.back();
        else router.dismissTo({ pathname: '/book/[id]/review', params: { id: bookId } });
    }, [saved, bookId, returnToOpener]);
    return close;
}

export function EditorField({ label, value, onChangeText, limit, multiline = true, numeric = false }: {
    label: string; value: string; onChangeText: (value: string) => void; limit?: number; multiline?: boolean; numeric?: boolean;
}) {
    return <View style={styles.section}>
        <Text style={styles.label}>{label}</Text>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText}
            multiline={multiline} keyboardType={numeric ? 'number-pad' : 'default'}
            style={[styles.input, multiline && styles.multiline]} selectionColor={colors.brand.camel} />
        {limit !== undefined && <Text style={value.length > limit ? styles.error : styles.meta}>{value.length} / {limit.toLocaleString('ko-KR')}자</Text>}
    </View>;
}

/**
 * #146 키보드가 올라오면 화면 높이를 줄여 입력칸이 가려지지 않게 한다. Android는 창 크기를 줄이는 height,
 * iOS(Expo Go 확인용)는 아래쪽 여백을 늘리는 padding이 맞다. 책 정보 줄은 내용과 함께 스크롤된다.
 */
export const keyboardBehavior = Platform.OS === 'ios' ? 'padding' : 'height';

/** FR-08 / S-51·S-53: 공개 범위는 책 상세(S-31)에서 책 단위로 정하고, 쓰기 화면은 저장될 공개 범위만 알린다. */
export function VisibilityNotice({ visibility, subject }: { visibility: 'PRIVATE' | 'PUBLIC'; subject: string }) {
    return <Text style={styles.meta}>
        {visibility === 'PUBLIC'
            ? `이 ${subject}은 공개로 저장돼요. 동기화되면 다른 독자도 볼 수 있어요.`
            : `이 ${subject}은 비공개로 저장돼요.`} 공개 범위는 책 상세에서 바꿀 수 있어요.
    </Text>;
}
