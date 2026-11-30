import { useEffect } from 'react';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Text, View } from 'react-native';
import { ApiError } from '../api/errors';
import { Screen, StateView } from '../components';
import { reportTitle, splitUserBookReviews, userBookReportNumbers, relativeWrittenTime } from '../domain/loungeRules';
import { BookHeader } from '../reviews/BookHeader';
import { NotePaper } from '../reviews/NotePaper';
import { OneLineCard } from '../reviews/OneLineCard';
import { reviewStyles } from '../reviews/styles';
import { LikeButton } from './LikeButton';
import { invalidateLoungeLists, useCachedUserBookFeed, useFeedItem, useRelativeTimeBase, useReviewLike } from './queries';
import { QueryError, removedReviewMessage } from './QueryState';

/**
 * S-72 · FR-08, FR-09 감상 상세. #148 모양은 독후감 상세(S-50 하위)와 같다: 제목 줄 "독후감 N"과 오른쪽 추천(좋아요) 하트,
 * 책 정보 줄(작성자 닉네임 포함), 쓴 때(#148 상대 시간, 작게 muted), 노트 종이 안의 전체 글, 한줄평이 함께 든 예전 감상이면 그 아래 한줄평 인용 카드.
 * 독후감 없이 한줄평만 있으면 제목이 "한줄평"이고 인용 카드만 보인다. 다른 사람 감상이라 수정·삭제 버튼은 없다.
 * 번호는 S-76에서 받아 둔 감상 모음으로 매기고(새로 요청하지 않는다), 모음이 없거나 쓴 시각을 모르면 번호 없이 "독후감"이다.
 */
export function ReviewDetailScreen({ id }: { id: string }) {
    const result = useFeedItem(id);
    const now = useRelativeTimeBase(result.dataUpdatedAt);
    const like = useReviewLike(id);
    const item = result.data;
    const siblings = useCachedUserBookFeed(item?.userBookId ?? '');
    const removed = [result.error, like.error].some(error => error instanceof ApiError && error.status === 404);
    const client = useQueryClient();
    // #91: 지워진 감상이 목록·검색에 남아 있지 않게 다시 받는다.
    useEffect(() => { if (removed) void invalidateLoungeLists(client); }, [removed, client]);
    const back = () => router.canGoBack() ? router.back() : router.replace('/(tabs)/lounge');
    if (!id || removed || result.isError || !item) {
        return <Screen title="감상 상세" back={back}>
            {!id ? <StateView kind="empty" message="볼 수 없는 감상이에요" />
                : removed ? <StateView kind="empty" message={removedReviewMessage} />
                    : result.isError ? <QueryError error={result.error} retry={() => { void result.refetch(); }} />
                        : <StateView kind="loading" />}
        </Screen>;
    }
    const body = item.body?.trim() ? item.body : null;
    const number = body && siblings ? userBookReportNumbers(splitUserBookReviews(siblings).reports).get(item.id) : undefined;
    const title = body ? reportTitle(number) : '한줄평';
    // #148 라운지는 쓴 때를 감상을 받은 시각 기준 상대 시간으로 보여 준다(내 감상 화면은 날짜 그대로).
    const date = body ? relativeWrittenTime(item.bodyWrittenAt, now) : null;
    return (
        <Screen title={title} back={back}
            action={<View style={reviewStyles.iconActions}>
                <LikeButton item={item} pending={like.pending} onPress={() => like.toggle(item)} />
            </View>}>
            <BookHeader testID="review-detail-book" title={item.bookTitle} author={item.bookAuthor} coverUrl={item.coverUrl}
                byline={item.nickname} mine={item.mine} />
            {date && <Text accessibilityLabel={date.label} style={reviewStyles.meta}>{date.text}</Text>}
            {body && <NotePaper>
                <Text selectable style={reviewStyles.noteText}>{body}</Text>
            </NotePaper>}
            {item.oneLine ? <OneLineCard testID="review-detail-one-line" text={item.oneLine} /> : null}
            {like.isError && <QueryError error={like.error} />}
        </Screen>
    );
}
