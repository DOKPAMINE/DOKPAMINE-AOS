import { Text } from 'react-native';
import { reviewStyles as styles } from './styles';

/** #148 내가 쓴 감상에 붙이는 칩 문구. 좋아요한 감상(S-80)과 라운지(S-70~76)가 같이 쓴다. */
export const mineChipText = '내 감상';

/**
 * #146 S-50 · #148 S-70~76·S-80: 작은 알약 칩(caption, muted, chip 바탕). 책 공개/비공개 칩과 "내 감상" 칩이 같이 쓴다.
 * 큰 글자에서도 줄이지 않는다. label을 주면 스크린리더가 그 문구로 읽는다.
 * #159 backgroundColor를 주면 바탕만 그 토큰 색으로 바꾼다(랭킹 내 행처럼 chip과 비슷한 강조 배경 위). 주지 않으면 그대로다.
 */
export function Chip({ text, label, backgroundColor, testID }: { text: string; label?: string; backgroundColor?: string; testID?: string }) {
    return <Text testID={testID} accessibilityLabel={label} style={[styles.chip, backgroundColor ? { backgroundColor } : null]}>{text}</Text>;
}
