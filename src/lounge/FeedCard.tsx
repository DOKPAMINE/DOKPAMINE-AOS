import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import type { FeedItem } from '../api/types';
import { loungeBoxLabel, relativeWrittenTime } from '../domain/loungeRules';
import { LikedCover } from '../my/LikedCover';
import { Avatar } from '../components';
import { Chip, mineChipText } from '../reviews/Chip';
import { reviewStyles } from '../reviews/styles';
import { colors, sizes } from '../theme';
import { LikeCount } from './LikeButton';
import { styles } from './styles';

/** #156 S-70 카드 책 띠의 작은 표지 크기. 표지가 없으면 같은 크기의 책 아이콘 칸이다. */
export const FEED_COVER = { width: 22, height: 30 } as const;

/**
 * #156 S-70·S-71 라운지 감상 카드. 사람의 책 하나가 카드 하나이고 내용은 대표 감상이다.
 * 머리: 왼쪽 프로필 동그라미(Avatar, 장식) + 오른쪽 두 줄 묶음(세로 가운데). 윗줄 닉네임(medium) + 내 감상이면 "내 감상" 칩,
 *   아랫줄 상대 시간(caption, muted보다 연한 보조 토큰 colors.subtle.text). 큰 글자에서 윗줄이 넘치면 칩이 다음 줄로 내려간다.
 * S-70(showBook, 기본): 감상 본문(본문 크기, 최대 2줄 말줄임) → sandSoft 책 띠(작은 표지 + 제목 1줄 + ›). 좋아요 수는 보여 주지 않는다.
 * S-71(showBook={false}): 같은 책 묶음 안이라 책 띠를 빼고, 감상 1줄 말줄임 + 오른쪽 하트·합계(likes)를 둔다.
 * 카드 전체가 누르는 영역 하나다. 누르면 그 사람이 그 책에 쓴 공개 감상 모음(S-76)을, userBookId가 없는 구버전 서버면 대표 감상 상세(S-72)를 연다.
 * 책 띠만 따로 눌러 S-71을 여는 것은 하지 않는다. S-71은 책 묶음 키(bookKey)로 열리는데 피드 응답에는 bookKey가 없기 때문이다.
 * 스크린리더는 화면 순서대로 닉네임 → (내 감상) → 쓴 때 → 감상 앞부분 → S-70은 『책 제목』, S-71은 좋아요 합계로 읽는다.
 */
export function FeedCard({ item, now, showBook = true, likes }: {
    item: FeedItem;
    /** #148 상대 시간의 기준 시각(목록을 받은 시각). */
    now: number;
    /** #156 false면 책 띠를 뺀다(S-71). */
    showBook?: boolean;
    /** #148 FR-09 S-71 그 사람이 이 책에 쓴 공개 감상의 좋아요 합계. 주면 감상 줄 오른쪽에 하트 + 숫자로 보여 준다. */
    likes?: number;
}) {
    const { fontScale } = useWindowDimensions();
    const text = (item.body || item.oneLine || '').trim();
    const date = relativeWrittenTime(item.bodyWrittenAt, now);
    const open = () => item.userBookId
        ? router.push({ pathname: '/lounge/user-books/[userBookId]', params: { userBookId: item.userBookId } })
        : router.push({ pathname: '/lounge/[id]', params: { id: item.id } });
    return (
        <Pressable testID="lounge-feed-card" accessibilityRole="button" onPress={open}
            style={({ pressed }) => [reviewStyles.reportRow, styles.feedCard, pressed && styles.suggestionPressed]}
            accessibilityLabel={loungeBoxLabel({ nickname: item.nickname, bookTitle: showBook ? item.bookTitle : undefined, mine: item.mine, text, date, likes })}
            accessibilityHint={item.userBookId ? '감상 모음을 열어요' : '감상 상세를 열어요'}>
            <View testID="lounge-box-author" style={styles.authorRow}>
                <Avatar name={item.nickname} />
                <View testID="lounge-box-author-text" style={styles.authorText}>
                    <View testID="lounge-box-nickname" style={reviewStyles.reportTitleRow}>
                        <Text style={styles.nickname}>{item.nickname}</Text>
                        {item.mine && <Chip testID="mine-chip" text={mineChipText} />}
                    </View>
                    {date ? <Text testID="lounge-box-time" style={styles.authorTime}>{date.text}</Text> : null}
                </View>
            </View>
            {likes !== undefined
                ? <View testID="lounge-box-body-row" style={styles.boxBodyRow}>
                    <Text testID="lounge-box-text" style={styles.boxBody} numberOfLines={1} ellipsizeMode="tail">{text}</Text>
                    {/* #148 좋아요한 감상(S-80) 사람 줄과 같은 하트 숫자. 0이면 빈 하트(muted)다. */}
                    <LikeCount testID="lounge-box-likes" count={likes} liked={likes > 0} />
                </View>
                : text ? <Text testID="lounge-feed-text" style={styles.body} numberOfLines={2} ellipsizeMode="tail">{text}</Text> : null}
            {showBook ? <View testID="lounge-feed-book" style={styles.feedBook}>
                <LikedCover uri={item.coverUrl} width={FEED_COVER.width} height={FEED_COVER.height} />
                <Text testID="lounge-feed-book-title" style={[styles.muted, styles.feedBookTitle]} numberOfLines={1} ellipsizeMode="tail">{item.bookTitle}</Text>
                <MaterialCommunityIcons testID="lounge-feed-book-chevron" name="chevron-right" size={Math.round(sizes.icon * 0.75 * fontScale)}
                    color={colors.text.muted} accessible={false} />
            </View> : null}
        </Pressable>
    );
}
