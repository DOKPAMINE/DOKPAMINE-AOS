import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import type { FeedItem } from '../api/types';
import { colors, sizes } from '../theme';
import { likeIconSize, styles } from './styles';

const hiddenIcon = { accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

/**
 * FR-09 S-72 · #113 S-76 · #148: 감상 하나의 추천(좋아요) 버튼. 테두리·바탕 없이 하트 아이콘과 옆의 작은 개수(muted)만 보인다.
 * 안 누름은 빈 하트(heart-outline, muted), 누름은 채운 하트(heart, state.error)라 색뿐 아니라 모양으로도 구분한다.
 * 보이는 크기는 작고 누르는 영역은 hitSlop으로 가로·세로 44dp 이상이다. 반영 중에는 흐리게 보이고 누를 수 없다.
 * 스크린리더는 "추천하기, 추천 2개"/"추천 취소, 추천 3개"로 읽고, 한 화면에 여럿이면 context로 어느 감상인지 앞에 붙인다.
 */
export function LikeButton({ item, pending, onPress, context }: {
    item: FeedItem; pending: boolean; onPress: () => void; context?: string;
}) {
    const action = item.likedByMe ? '추천 취소' : '추천하기';
    const label = `${context ? `${context} ` : ''}${action}, 추천 ${item.likeCount}개`;
    return (
        <Pressable testID="like-button" accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ selected: item.likedByMe, disabled: pending, busy: pending }}
            hitSlop={(sizes.minTouch - likeIconSize) / 2}
            disabled={pending} onPress={onPress} style={({ pressed }) => [styles.like, (pressed || pending) && styles.likePressed]}>
            <MaterialCommunityIcons testID="like-icon" name={item.likedByMe ? 'heart' : 'heart-outline'} size={likeIconSize}
                color={item.likedByMe ? colors.state.error : colors.text.muted} {...hiddenIcon} />
            <Text testID="like-count" style={styles.likeCount}>{item.likeCount}</Text>
        </Pressable>
    );
}

/**
 * #148 누를 수 없는 추천 표시(하트 + 작은 개수). 추천 버튼과 같은 모양이다. 줄 라벨이 개수를 읽으므로 보조 기술에서 숨긴다.
 * S-71 구버전 감상 줄과 S-80 좋아요한 감상 사람 줄(내가 추천한 감상 수라 채운 하트)이 쓴다.
 */
export function LikeCount({ count, liked, testID = 'like-count-view' }: { count: number; liked: boolean; testID?: string }) {
    return <View testID={testID} style={styles.like} {...hiddenIcon}>
        <MaterialCommunityIcons testID={`${testID}-icon`} name={liked ? 'heart' : 'heart-outline'} size={likeIconSize}
            color={liked ? colors.state.error : colors.text.muted} {...hiddenIcon} />
        <Text style={styles.likeCount}>{count}</Text>
    </View>;
}
