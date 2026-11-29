import { useState, type PropsWithChildren } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { noteLineHeight, noteMinHeight, notePadding, reviewStyles as styles } from './styles';

const hidden = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants', pointerEvents: 'none' } as const;

/**
 * #146 S-50·S-53: 독후감 본문을 "줄 노트 한 장 + 뒤에 한 장 더"로 보여 주는 칸. 독후감 상세 본문과 독후감 쓰기·수정 입력칸이 같이 쓴다
 * (패키지·이미지 없이 View만).
 * - 앞 종이: card 바탕, sand 테두리, 옅은 그림자. 뒤 종이: 같은 크기 chip 바탕을 약 2도 돌리고 오른쪽 아래로 어긋나게 깐다.
 * - lines면 글자 줄 간격(noteLineHeight × 글자 크기 배율 fontScale)마다 연한 가로줄만 긋는다(세로선 없음). 높이는 onLayout으로 재서
 *   들어가는 개수만 그린다. 줄과 뒤 종이는 꾸밈이라 보조 기술에서 숨기고 터치도 받지 않는다.
 * - 내용이 짧아도 최소 높이는 noteMinHeight(약 300)다.
 */
export function NotePaper({ minHeight = noteMinHeight, lines = true, testID = 'note-paper', children }: PropsWithChildren<{
    minHeight?: number; lines?: boolean; testID?: string;
}>) {
    const { fontScale } = useWindowDimensions();
    const [height, setHeight] = useState(0);
    // 글자를 크게 하면 Text의 lineHeight도 같은 배율로 커지므로 줄 간격도 맞춰 키운다.
    const step = noteLineHeight * fontScale;
    const count = lines && step > 0 ? Math.max(0, Math.floor((height - notePadding.top - notePadding.bottom) / step)) : 0;
    return <View testID={testID} style={[styles.noteStack, { minHeight }]}>
        <View testID="note-sheet" {...hidden} style={styles.noteSheet} />
        <View testID={`${testID}-page`} style={[styles.notePaper, { minHeight }]} onLayout={event => setHeight(event.nativeEvent.layout.height)}>
            {Array.from({ length: count }, (_, index) =>
                <View key={index} testID="note-line" {...hidden} style={[styles.noteLine, { top: notePadding.top + step * (index + 1) }]} />)}
            <View style={styles.noteContent}>{children}</View>
        </View>
    </View>;
}
