import { useEffect, useState } from 'react';
import { router, usePreventRemove } from 'expo-router';
import { Alert, Platform, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, sizes } from '../theme';
import { NotePaper } from './NotePaper';
import { noteLineHeight, reviewStyles as styles } from './styles';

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

/** #146: 입력칸 안 오른쪽 아래의 글자 수. 제한을 넘으면 error 색이다. */
function CharCount({ value, limit }: { value: string; limit: number }) {
    return <Text style={[styles.count, value.length > limit && styles.countOver]}>{value.length} / {limit.toLocaleString('ko-KR')}자</Text>;
}

/**
 * #146 S-51: 한줄평 입력칸. 흰 바탕·sand 테두리 칸 안에 1~3줄 입력과 오른쪽 아래 글자 수. 화면에 보이는 라벨 대신
 * 보조 기술에는 accessibilityLabel("한줄평")로 알린다.
 */
export function OneLineField({ value, onChangeText, limit }: { value: string; onChangeText: (value: string) => void; limit: number }) {
    return <View testID="one-line-field" style={styles.oneLineBox}>
        <TextInput accessibilityLabel="한줄평" value={value} onChangeText={onChangeText} multiline
            placeholder="이 책을 한마디로 남겨 보세요" placeholderTextColor={colors.text.muted}
            style={styles.oneLineInput} selectionColor={colors.brand.camel} />
        <CharCount value={value} limit={limit} />
    </View>;
}

/**
 * #146 S-53: 독후감 입력칸. 독후감 상세와 같은 노트 종이(NotePaper) 안에 쓰고, 오른쪽 아래에 글자 수를 둔다.
 * iOS의 여러 줄 TextInput은 lineHeight를 줄마다 정확히 지키지 않아 가로줄과 글자가 어긋날 수 있으므로 iOS에서는 가로줄을 빼고
 * 종이·여백선·겹친 종이만 보인다(Android는 가로줄도 보인다).
 */
export function NoteField({ value, onChangeText, limit }: { value: string; onChangeText: (value: string) => void; limit: number }) {
    return <NotePaper testID="note-field" minHeight={noteInputMinHeight} lines={Platform.OS !== 'ios'}>
        <TextInput accessibilityLabel="독후감" value={value} onChangeText={onChangeText} multiline scrollEnabled={false}
            placeholder="이 책을 읽고 어떤 생각이 들었나요?" placeholderTextColor={colors.text.muted}
            style={styles.noteInput} selectionColor={colors.brand.camel} />
        <CharCount value={value} limit={limit} />
    </NotePaper>;
}

// 독후감 입력칸 최소 높이(약 240): 노트 줄 8줄 남짓.
const noteInputMinHeight = noteLineHeight * 8;

/**
 * #146 키보드가 올라오면 화면 높이를 줄여 입력칸이 가려지지 않게 한다. Android는 창 크기를 줄이는 height,
 * iOS(Expo Go 확인용)는 아래쪽 여백을 늘리는 padding이 맞다. 책 정보 줄은 내용과 함께 스크롤된다.
 */
export const keyboardBehavior = Platform.OS === 'ios' ? 'padding' : 'height';

/**
 * FR-08 / S-51·S-53: 공개 범위는 책 상세(S-31)에서 책 단위로 정하고, 쓰기 화면은 저장될 공개 범위만 알린다.
 * #146 아이콘(공개 earth / 비공개 lock-outline) + 한 줄로 작게 muted로 줄였다.
 */
export function VisibilityNotice({ visibility }: { visibility: 'PRIVATE' | 'PUBLIC' }) {
    const name = visibility === 'PUBLIC' ? '공개' : '비공개';
    return <View testID="visibility-notice" style={styles.visibilityRow}>
        <MaterialCommunityIcons testID="visibility-notice-icon" name={visibility === 'PUBLIC' ? 'earth' : 'lock-outline'} size={sizes.icon * 0.75}
            color={colors.text.muted} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
        <Text style={styles.visibilityText}>{name}로 저장돼요 · 책 상세에서 바꿀 수 있어요</Text>
    </View>;
}
