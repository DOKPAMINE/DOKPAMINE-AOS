import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { FeedItem } from '../api/types';
import { loungeBoxLabel, relativeWrittenTime } from '../domain/loungeRules';
import { Avatar } from '../components';
import { Chip, mineChipText } from '../reviews/Chip';
import { reviewStyles } from '../reviews/styles';
import { LikeCount } from './LikeButton';
import { styles } from './styles';

/**
 * #113 S-71: 책 묶음 안에서 사람의 책 하나를 박스 하나로 보여 준다. 내용은 대표 감상이다.
 * 표지와 책 제목은 책 정보 카드에서 한 번만 보여 주므로, 박스에는 닉네임과 감상 앞부분만 둔다.
 * #156 라운지 카드(FeedCard)와 같은 흰 카드다. 1줄: 프로필 동그라미(Avatar) + 닉네임(medium) + 내 감상 칩 + " · 상대 시간", 2줄: 감상 1줄 말줄임 + 오른쪽 하트·합계.
 * (#156 S-70 라운지 피드는 FeedCard를 쓴다.)
 * #148 날짜 줄 대신 닉네임 줄 끝에 " · 3분 전"처럼 상대 시간을 작게 붙이고, 한 줄에 안 들어가면 시간만 다음 줄로 내려간다.
 * #148 내가 쓴 박스면 닉네임 오른쪽에 좋아요한 감상(S-80)과 같은 "내 감상" 칩을 둔다(큰 글자에서는 다음 줄로 내려간다).
 * 감상 줄은 남은 너비만 쓰고(flex 1, minWidth 0) 1줄로 줄인다. 글자 크기 설정을 막지 않는다.
 * 스크린리더도 화면과 같은 순서로 읽고, 누르면 무엇이 열리는지는 힌트로 알린다.
 * 누르면 그 사람이 그 책에 쓴 공개 감상 모음(S-76)을 연다. userBookId를 주지 않는 구버전 서버면 대표 감상의 상세(S-72)를 연다.
 */
export function LoungeBox({ item, now, likes }: {
    item: FeedItem;
    /** #148 S-70·S-71 상대 시간의 기준 시각(목록을 받은 시각). */
    now: number;
    /** #148 FR-09 S-71 그 사람이 이 책에 쓴 공개 감상의 좋아요 합계. 주면 오른쪽 아래에 하트 + 숫자로 보여 준다. */
    likes?: number;
}) {
    const text = item.body || item.oneLine || '';
    const date = relativeWrittenTime(item.bodyWrittenAt, now);
    const open = () => item.userBookId
        ? router.push({ pathname: '/lounge/user-books/[userBookId]', params: { userBookId: item.userBookId } })
        : router.push({ pathname: '/lounge/[id]', params: { id: item.id } });
    return (
        <Pressable accessibilityRole="button" onPress={open}
            style={({ pressed }) => [reviewStyles.reportRow, styles.feedCard, pressed && styles.suggestionPressed]}
            accessibilityLabel={loungeBoxLabel({ nickname: item.nickname, mine: item.mine, text, date, likes })}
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
            <View testID="lounge-box-body-row" style={styles.boxBodyRow}>
                <Text testID="lounge-box-text" style={styles.boxBody} numberOfLines={1} ellipsizeMode="tail">{text}</Text>
                {/* #148 좋아요한 감상(S-80) 사람 줄과 같은 하트 숫자. 0이면 빈 하트(muted)다. 스크린리더는 박스 문구 끝에 "좋아요 N개"로 읽는다. */}
                {likes !== undefined && <LikeCount testID="lounge-box-likes" count={likes} liked={likes > 0} />}
            </View>
        </Pressable>
    );
}
