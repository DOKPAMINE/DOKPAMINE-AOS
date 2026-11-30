import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../api/errors';
import type { FeedItem } from '../api/types';
import { Screen, StateView } from '../components';
import { reportTitle, splitUserBookReviews, userBookReportNumbers, relativeWrittenTime } from '../domain/loungeRules';
import { invalidateLikedBooks } from '../my/likedQueries';
import { BookHeader } from '../reviews/BookHeader';
import { OneLineCard } from '../reviews/OneLineCard';
import { ReportCard, ReportGroup, ReviewSection } from '../reviews/ReportRow';
import { LikeButton } from './LikeButton';
import { invalidateLoungeLists, loungeKeys, refetchUserBookFeed, useReviewLike, useUserBookFeed, useRelativeTimeBase } from './queries';
import { QueryError, removedReviewMessage } from './QueryState';

const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

/**
 * #113 S-76 책 감상 모음: S-70 박스를 누르면 그 사람이 그 책에 쓴 공개 감상 전부를 한줄평·독후감으로 나눠 보여 준다.
 * #148 모양은 감상 화면(S-50)과 같다: 책 정보 줄(작성자 닉네임 포함) → 한줄평 인용 카드 → 테두리로 묶은 독후감 카드.
 * #92 라운지 규칙을 따른다. 화면에 돌아올 때·아래로 당길 때·감상 동기화가 끝났을 때(connectLoungeSyncRefresh) 다시 받고,
 * 404면 삭제됐거나 비공개로 바뀌었다고 알리고 라운지 목록을 다시 받게 한다.
 * backFallback은 제목 줄 < 버튼(#140)으로 돌아갈 이전 화면이 없을 때 갈 곳이다.
 * #132 마이의 좋아요한 감상 목록에서 열면 /liked-reviews이고, 라운지에서 열면 기본값이다.
 * #132 404면 좋아요한 감상 조회도 무효로 해, 좋아요 목록으로 돌아갔을 때 그 줄이 사라지게 한다.
 */
export function UserBookReviewsScreen({ userBookId, backFallback = '/(tabs)/lounge' }: {
    userBookId: string; backFallback?: Href;
}) {
    const result = useUserBookFeed(userBookId);
    const now = useRelativeTimeBase(result.dataUpdatedAt);
    const client = useQueryClient();
    const [refreshing, setRefreshing] = useState(false);
    const removed = isNotFound(result.error);
    useFocusEffect(useCallback(() => {
        if (userBookId) void refetchUserBookFeed(client, userBookId);
    }, [client, userBookId]));
    useEffect(() => {
        if (!removed) return;
        void invalidateLoungeLists(client, loungeKeys.userBook(userBookId));
        void invalidateLikedBooks(client);
    }, [removed, client, userBookId]);
    // 진행 중인 조회는 취소하지 않고 그 결과를 기다린다. 실패는 목록 자리에 안내한다.
    const refresh = userBookId ? () => {
        setRefreshing(true);
        void result.refetch({ cancelRefetch: false }).finally(() => setRefreshing(false));
    } : undefined;
    const items = result.data ?? [];
    const { oneLines, reports } = splitUserBookReviews(items);
    // 카드는 서버 순서 그대로 두고 번호만 쓴 순서(bodyWrittenAt)로 매긴다. 쓴 시각을 모르면 번호 없이 날짜만 보인다.
    const numbers = userBookReportNumbers(reports);
    const first = items[0];
    return (
        <Screen title="감상 모음" refreshing={refreshing} onRefresh={refresh}
            back={() => router.canGoBack() ? router.back() : router.replace(backFallback)}>
            {!userBookId ? <StateView kind="empty" message="볼 수 없는 감상이에요" />
                : removed ? <StateView kind="empty" message={removedReviewMessage} />
                    : result.isError ? <QueryError error={result.error} retry={() => { void result.refetch(); }} />
                        : result.isPending ? <StateView kind="loading" />
                            : !first ? <StateView kind="empty" message="아직 공개된 감상이 없어요" /> : <>
                                {/* #148 감상 화면(S-50)과 같은 책 정보 줄. 모두 한 사람의 감상이라 작성자 닉네임은 저자 아래에 한 번만 둔다.
                                    공개된 감상만 오므로 공개 칩은 두지 않는다. 다른 사람 감상이라 수정·삭제 버튼이 없다. */}
                                <BookHeader testID="user-book-header" header title={first.bookTitle} author={first.bookAuthor} coverUrl={first.coverUrl}
                                    byline={first.nickname} mine={first.mine} />
                                {oneLines.length > 0 && <ReviewSection testID="one-line-section" title="한줄평">
                                    {oneLines.map(item => <LoungeReview key={item.id} item={item} userBookId={userBookId} now={now} />)}
                                </ReviewSection>}
                                {reports.length > 0 && <ReviewSection testID="report-section" title="독후감" count={reports.length}>
                                    <ReportGroup>
                                        {reports.map(item => <LoungeReview key={item.id} item={item} userBookId={userBookId} now={now} number={numbers.get(item.id)} report />)}
                                    </ReportGroup>
                                </ReviewSection>}
                            </>}
        </Screen>
    );
}

/**
 * #148 S-76 감상 하나. 한줄평은 감상 화면과 같은 인용 카드, 독후감은 같은 카드("독후감 N" → 미리보기 1줄 → 날짜)이고
 * 오른쪽 아래에 추천(좋아요) 하트를 둔다. 독후감 카드를 누르면 S-72 상세(전체 글)를 연다. 한줄평은 상세로 가지 않는다.
 * 한줄평과 독후감이 함께 든 예전 감상은 독후감에만 한 번 나오고, 상세에서 한줄평도 함께 보인다.
 */
function LoungeReview({ item, userBookId, now, number, report = false }: {
    item: FeedItem; userBookId: string;
    /** #148 쓴 때를 상대 시간("3분 전", "어제", "11. 25.")으로 보여 줄 기준 시각(감상 모음을 받은 시각). */
    now: number;
    number?: number; report?: boolean;
}) {
    const like = useReviewLike(item.id, loungeKeys.userBook(userBookId));
    const client = useQueryClient();
    const likeRemoved = isNotFound(like.error);
    // 좋아요가 404면 그 감상이 지워졌거나 비공개로 바뀌었다. 감상 모음과 라운지 목록을 다시 받아 남은 감상만 보여 준다.
    useEffect(() => { if (likeRemoved) void invalidateLoungeLists(client); }, [likeRemoved, client]);
    const date = relativeWrittenTime(item.bodyWrittenAt, now);
    const title = reportTitle(number);
    const context = !report ? '한줄평' : number !== undefined || !date ? title : `${date.label} 독후감`;
    const accessory = likeRemoved ? undefined
        : <LikeButton item={item} pending={like.pending} context={context} onPress={() => like.toggle(item)} />;
    const body = item.body?.trim() ?? '';
    return <>
        {report
            ? <ReportCard testID="lounge-report" title={title} preview={body} date={date?.text}
                label={[title, body, date?.label].filter(Boolean).join(', ')} hint="전체 글을 열어요"
                onPress={() => router.push({ pathname: '/lounge/[id]', params: { id: item.id } })} accessory={accessory} />
            : <OneLineCard testID="lounge-one-line" text={item.oneLine ?? ''} accessory={accessory} />}
        {likeRemoved ? <StateView kind="empty" message={removedReviewMessage} />
            : like.isError ? <QueryError error={like.error} /> : null}
    </>;
}
