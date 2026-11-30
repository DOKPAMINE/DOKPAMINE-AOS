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
import { styles } from './styles';

/** #156 S-70 카드 책 띠의 작은 표지 크기. 표지가 없으면 같은 크기의 책 아이콘 칸이다. */
export const FEED_COVER = { width: 22, height: 30 } as const;

/**
 * #156 S-70 최근 공개 감상 카드(SNS 글 모양). 사람의 책 하나가 카드 하나이고 내용은 대표 감상이다.
 * 1줄: 프로필 동그라미(Avatar, 장식) + 닉네임(medium) + 내 감상이면 "내 감상" 칩 + " · 상대 시간"(작게 muted). 큰 글자에서 넘치면 다음 줄로 내려간다.
 * 2줄: 감상 본문(본문 크기, 최대 2줄 말줄임).
 * 3줄: sandSoft 둥근 띠 안에 작은 표지 + 책 제목(작게 muted, 1줄 말줄임, 『』 없이) + 오른쪽 ›.
 * 피드에서는 좋아요 수를 보여 주지 않는다.
 * 카드 전체가 누르는 영역 하나다. 누르면 그 사람이 그 책에 쓴 공개 감상 모음(S-76)을, userBookId가 없는 구버전 서버면 대표 감상 상세(S-72)를 연다.
 * 책 띠만 따로 눌러 S-71을 여는 것은 하지 않는다. S-71은 책 묶음 키(bookKey)로 열리는데 피드 응답에는 bookKey가 없기 때문이다.
 * 스크린리더는 화면 순서대로 닉네임 → (내 감상) → 쓴 때 → 감상 앞부분 → 『책 제목』으로 읽는다.
 */
export function FeedCard({ item, now }: { item: FeedItem; now: number }) {
    const { fontScale } = useWindowDimensions();
    const text = (item.body || item.oneLine || '').trim();
    const date = relativeWrittenTime(item.bodyWrittenAt, now);
    const open = () => item.userBookId
        ? router.push({ pathname: '/lounge/user-books/[userBookId]', params: { userBookId: item.userBookId } })
        : router.push({ pathname: '/lounge/[id]', params: { id: item.id } });
    return (
        <Pressable testID="lounge-feed-card" accessibilityRole="button" onPress={open}
            style={({ pressed }) => [reviewStyles.reportRow, styles.feedCard, pressed && styles.suggestionPressed]}
            accessibilityLabel={loungeBoxLabel({ nickname: item.nickname, bookTitle: item.bookTitle, mine: item.mine, text, date })}
            accessibilityHint={item.userBookId ? '감상 모음을 열어요' : '감상 상세를 열어요'}>
            {/* #156 닉네임 왼쪽 프로필 동그라미(장식). 닉네임·칩·시간은 그 오른쪽 칸에서 줄바꿈하고, 아래 줄은 들여쓰지 않는다. */}
            <View testID="lounge-box-author" style={styles.authorRow}>
                <Avatar name={item.nickname} />
                <View testID="lounge-box-nickname" style={[reviewStyles.reportTitleRow, styles.authorText]}>
                    <Text style={styles.nickname}>{item.nickname}</Text>
                    {item.mine && <Chip testID="mine-chip" text={mineChipText} />}
                    {date ? <Text testID="lounge-box-time" style={styles.muted}>{`· ${date.text}`}</Text> : null}
                </View>
            </View>
            {text ? <Text testID="lounge-feed-text" style={styles.body} numberOfLines={2} ellipsizeMode="tail">{text}</Text> : null}
            <View testID="lounge-feed-book" style={styles.feedBook}>
                <LikedCover uri={item.coverUrl} width={FEED_COVER.width} height={FEED_COVER.height} />
                <Text testID="lounge-feed-book-title" style={[styles.muted, styles.feedBookTitle]} numberOfLines={1} ellipsizeMode="tail">{item.bookTitle}</Text>
                <MaterialCommunityIcons testID="lounge-feed-book-chevron" name="chevron-right" size={Math.round(sizes.icon * 0.75 * fontScale)}
                    color={colors.text.muted} accessible={false} />
            </View>
        </Pressable>
    );
}
