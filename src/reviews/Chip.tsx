import { Text } from 'react-native';
import { reviewStyles as styles } from './styles';

/** #148 내가 쓴 감상에 붙이는 칩 문구. 좋아요한 감상(S-80)과 라운지(S-70~76)가 같이 쓴다. */
export const mineChipText = '내 감상';

/**
 * #146 S-50 · #148 S-70~76·S-80: 작은 알약 칩(caption, muted, chip 바탕). 책 공개/비공개 칩과 "내 감상" 칩이 같이 쓴다.
 * 큰 글자에서도 줄이지 않는다. label을 주면 스크린리더가 그 문구로 읽는다.
 */
export function Chip({ text, label, testID }: { text: string; label?: string; testID?: string }) {
    return <Text testID={testID} accessibilityLabel={label} style={styles.chip}>{text}</Text>;
}
