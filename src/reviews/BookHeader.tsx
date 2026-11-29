import { Text, View } from 'react-native';
import { LikedCover } from '../my/LikedCover';
import { sizes } from '../theme';
import { reviewStyles as styles } from './styles';

/**
 * #146 S-50 감상·독후감 상세 맨 위의 책 정보 한 줄. 작은 표지(둥근 모서리 + 얇은 테두리)와 제목·저자를 세로 가운데로 맞춘다.
 * 표지가 없거나 못 불러오면 책 아이콘 칸이다(LikedCover). 표지는 꾸밈이라 보조 기술에서 숨긴다. 큰 글자에서는 제목이 여러 줄로 늘어난다.
 */
export function BookHeader({ title, author, coverUrl }: { title: string; author?: string | null; coverUrl?: string | null }) {
    return <View testID="review-book" style={styles.bookRow}>
        <View testID="review-book-cover" style={styles.cover}>
            <LikedCover key={coverUrl ?? 'none'} uri={coverUrl} width={sizes.minTouch} />
        </View>
        <View style={styles.bookText}>
            <Text style={styles.heading}>{title}</Text>
            {author ? <Text style={styles.meta}>{author}</Text> : null}
        </View>
    </View>;
}
