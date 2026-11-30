import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { FeedItem } from '../api/types';
import { loungeBoxLabel, relativeWrittenTime, writtenDate } from '../domain/loungeRules';
import { BookCover } from '../shelf/BookCover';
import { Chip, mineChipText } from '../reviews/Chip';
import { reviewStyles } from '../reviews/styles';
import { BracketTitle } from './BracketTitle';
import { LikeCount } from './LikeButton';
import { styles } from './styles';

/** #113 S-70 박스 표지 너비. 높이는 책장 표지(BookCover)와 같은 2:3 비율이다. */
export const BOX_COVER_WIDTH = 44;

/**
 * #113 S-70·S-71: 사람의 책 하나를 박스 하나로 보여 준다. 내용은 대표 감상이다.
 * S-70(showBook)은 왼쪽에 작은 책 앞표지(없거나 불러오지 못하면 책장의 기본 표지), 오른쪽 칸에
 * "『제목』", 닉네임, 감상 앞부분을 세로로 둔다. #148 날짜 줄 대신 닉네임 줄 끝에 " · 3분 전"처럼 상대 시간을 작게 붙이고,
 * 한 줄에 안 들어가면 시간만 다음 줄로 내려간다.
 * S-71은 표지와 책 제목을 책 묶음 제목에서 한 번만 보여 주므로, 박스에는 닉네임, 감상 앞부분, 날짜만 둔다.
 * #148 내가 쓴 박스면 닉네임 오른쪽에 좋아요한 감상(S-80)과 같은 "내 감상" 칩을 둔다(큰 글자에서는 다음 줄로 내려간다).
 * 글 칸은 남은 너비만 쓰고(flex 1, minWidth 0) 그 안에서 줄바꿈한다. 글자 크기 설정을 막지 않는다.
 * 스크린리더도 화면과 같은 순서로 읽고, 누르면 무엇이 열리는지는 힌트로 알린다.
 * 누르면 그 사람이 그 책에 쓴 공개 감상 모음(S-76)을 연다. userBookId를 주지 않는 구버전 서버면 대표 감상의 상세(S-72)를 연다.
 */
export function LoungeBox({ item, showBook = true, now, likes }: {
    item: FeedItem; showBook?: boolean;
    /** #148 S-70 상대 시간의 기준 시각(목록을 받은 시각). 주면 날짜 줄 대신 닉네임 줄 끝에 상대 시간을 붙인다. */
    now?: number;
    /** #148 FR-09 S-71 그 사람이 이 책에 쓴 공개 감상의 좋아요 합계. 주면 오른쪽 아래에 하트 + 숫자로 보여 준다. */
    likes?: number;
}) {
    // #148 S-70·S-71 박스는 감상 화면(S-50)의 독후감 카드와 같은 흰 카드(sand 테두리)다.
    const text = item.body || item.oneLine || '';
    const relative = showBook && now !== undefined;
    const date = relative ? relativeWrittenTime(item.bodyWrittenAt, now) : writtenDate(item.bodyWrittenAt);
    const open = () => item.userBookId
        ? router.push({ pathname: '/lounge/user-books/[userBookId]', params: { userBookId: item.userBookId } })
        : router.push({ pathname: '/lounge/[id]', params: { id: item.id } });
    return (
        <Pressable accessibilityRole="button" onPress={open}
            style={({ pressed }) => [reviewStyles.reportRow, styles.row, pressed && reviewStyles.pressed]}
            accessibilityLabel={loungeBoxLabel({ nickname: item.nickname, bookTitle: showBook ? item.bookTitle : undefined, mine: item.mine, text, date, likes })}
            accessibilityHint={item.userBookId ? '감상 모음을 열어요' : '감상 상세를 열어요'}>
            {showBook ? <BookCover key={item.coverUrl ?? 'none'} uri={item.coverUrl ?? null} genre={item.genre} width={BOX_COVER_WIDTH} /> : null}
            <View testID="lounge-box-text" style={styles.rowText}>
                {showBook ? <>
                    {/* 제목은 1줄까지 보이고 넘치면 …으로 줄인다. 』는 항상 보인다. */}
                    <BracketTitle title={item.bookTitle} style={styles.titleSmall} maxLines={1} />
                </> : null}
                <View testID="lounge-box-nickname" style={reviewStyles.reportTitleRow}>
                    <Text style={showBook ? styles.muted : styles.titleSmall}>{item.nickname}</Text>
                    {item.mine && <Chip testID="mine-chip" text={mineChipText} />}
                    {relative && date ? <Text testID="lounge-box-time" style={styles.muted}>{`· ${date.text}`}</Text> : null}
                </View>
                <Text style={styles.body} numberOfLines={3}>{text}</Text>
                {!relative && date ? <Text style={styles.muted}>{date.text}</Text> : null}
            </View>
            {/* #148 좋아요한 감상(S-80) 사람 줄과 같은 하트 숫자. 0이면 빈 하트(muted)다. 스크린리더는 박스 문구 끝에 "좋아요 N개"로 읽는다. */}
            {likes !== undefined && <View style={styles.boxLikes}>
                <LikeCount testID="lounge-box-likes" count={likes} liked={likes > 0} />
            </View>}
        </Pressable>
    );
}
