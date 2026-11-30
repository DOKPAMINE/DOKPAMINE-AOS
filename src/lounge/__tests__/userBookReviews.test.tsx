import { router, Slot, Stack } from 'expo-router';
import { Dimensions, RefreshControl, StyleSheet, type RefreshControlProps } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { isLoaded } from 'expo-font';
import Lounge from '../../../app/(tabs)/lounge';
import Search from '../../../app/lounge/search';
import Detail from '../../../app/lounge/[id]';
import UserBook from '../../../app/lounge/user-books/[userBookId]';
import { feedItem, feedList, feedUserBook, likeReview, searchBookReviews, unlikeReview } from '../../api/endpoints';
import { ApiError } from '../../api/errors';
import type { BookReviewSearchResponse, FeedItem } from '../../api/types';
import { colors, radii } from '../../theme';
import { connectLoungeSyncRefresh, loungeKeys } from '../queries';
import { openingBracketIndent, previewText } from '../../domain/loungeRules';
import { reviewStyles } from '../../reviews/styles';

jest.mock('../../api/endpoints', () => ({
    feedItem: jest.fn(), feedList: jest.fn(), feedUserBook: jest.fn(), likeReview: jest.fn(), searchBookReviews: jest.fn(), unlikeReview: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: jest.fn() } }));
// #124 isLoaded가 false인 테스트에서도 검색창 돋보기가 글꼴을 불러오지 않게 loadAsync를 대신한다.
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: jest.fn(), loadAsync: jest.fn() }));

const base = { nickname: '독자', bookTitle: '데미안', bookAuthor: '헤르만 헤세', genre: '소설', likeCount: 2, likedByMe: false, mine: false };
const reportNew: FeedItem = { ...base, id: 'review-new', userBookId: 'user-book-1', oneLine: null,
    body: '두 번째로 읽으니 싱클레어가 다르게 보였어요.', bodyWrittenAt: '2026-11-24T15:30:00Z' };
const oneLine: FeedItem = { ...base, id: 'review-one-line', userBookId: 'user-book-1', oneLine: '나를 돌아보는 책', body: null, bodyWrittenAt: null };
const legacy: FeedItem = { ...base, id: 'review-legacy', userBookId: 'user-book-1', oneLine: '예전 한줄평',
    body: '처음 읽었을 때의 독후감이에요.', bodyWrittenAt: '2026-10-01T00:00:00Z' };
const otherBox: FeedItem = { ...base, id: 'review-other', userBookId: 'user-book-2', nickname: '산책', bookTitle: '어린 왕자',
    bookAuthor: '생텍쥐페리', oneLine: '어른이 되어 다시 읽은 책', body: '여우의 말이 오래 남았어요.', bodyWrittenAt: '2026-11-20T01:00:00Z', likeCount: 9 };

// S-70 박스는 『제목』 → 닉네임 → 쓴 때(#148 상대 시간) → 감상 순서로 읽는다. 테스트의 지금은 KST 2026년 12월 10일이다.
const boxName = '『데미안』, 독자, 11월 25일에 쓴 독후감, 두 번째로 읽으니 싱클레어가 다르게 보였어요.';
const testNow = Date.parse('2026-12-10T12:00:00+09:00');
const hidden = { includeHiddenElements: true };
const openBox = '감상 모음을 열어요';
const openReport = '전체 글을 열어요';
// #148 라운지의 쓴 때는 상대 시간이고, 올해면 "M. D."(스크린리더 "M월 D일")다.
const reportNewLabel = '독후감 2, 두 번째로 읽으니 싱클레어가 다르게 보였어요., 11월 25일';
const legacyLabel = '독후감 1, 처음 읽었을 때의 독후감이에요., 10월 1일';
const removedMessage = '삭제됐거나 비공개로 바뀐 감상이에요.';
const offlineMessage = '인터넷에 연결되어 있지 않아요. 연결되면 다시 시도해 주세요.';
const notFound = () => new ApiError('http', 'NOT_FOUND', '감상이 없어요.', 404);
const pull = () => (RefreshControl as unknown as { latestRef: { props: RefreshControlProps } }).latestRef.props;
const labelOf = (node: { props: { accessibilityLabel?: string; children?: unknown } }) => node.props.accessibilityLabel ?? node.props.children;
const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) ?? {};

type Node = ReturnType<typeof screen.getByTestId>;
/** 화면에 그려지는 순서대로 칸 안의 글(호스트 Text)을 모은다. */
const texts = (node: Node) => {
    const found: Node[] = [];
    const walk = (parent: Node) => {
        for (const child of parent.children) {
            if (typeof child === 'string') continue;
            if (child.type === 'Text') found.push(child);
            else walk(child);
        }
    };
    walk(node);
    return found;
};

let client: QueryClient;
const screens = {
    '(tabs)/lounge': Lounge,
    'lounge/search': Search,
    'lounge/[id]': Detail,
    'lounge/user-books/[userBookId]': UserBook,
};
const routes = { _layout: () => <QueryClientProvider client={client}><Slot /></QueryClientProvider>, ...screens };
// 상세로 갔다 돌아와도 앞 화면이 남아 있는 스택. 화면 복귀와 뒤로 가기를 확인한다.
const stackRoutes = { _layout: () => <QueryClientProvider client={client}><Stack /></QueryClientProvider>, ...screens };

beforeEach(() => {
    jest.resetAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    onlineManager.setOnline(true);
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true, isInternetReachable: true } as NetInfoState);
    // 앱은 Noto Sans KR을 불러온 뒤 화면을 그린다.
    jest.mocked(isLoaded).mockReturnValue(true);
    jest.spyOn(Date, 'now').mockReturnValue(testNow);
    jest.mocked(feedList).mockResolvedValue([reportNew, otherBox]);
    jest.mocked(feedUserBook).mockResolvedValue([reportNew, oneLine, legacy]);
    jest.mocked(feedItem).mockImplementation(async id => [reportNew, oneLine, legacy, otherBox].find(item => item.id === id)!);
    jest.mocked(likeReview).mockResolvedValue({ likeCount: 3, likedByMe: true });
    jest.mocked(unlikeReview).mockResolvedValue({ likeCount: 2, likedByMe: false });
});
afterEach(() => { client.clear(); onlineManager.setOnline(true); });

test('#113 FR-08 S-70 최근 공개 감상은 서버 순서대로 사람의 책 박스로 보이고 제목·닉네임·독후감 앞부분·쓴 날짜를 보여 줘요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge' });
    const boxes = await screen.findAllByHintText(openBox);
    expect(boxes.map(labelOf)).toEqual([boxName, '『어린 왕자』, 산책, 11월 20일에 쓴 독후감, 여우의 말이 오래 남았어요.']);
    // #148 날짜 줄은 없고 닉네임 줄 끝에 쓴 때를 붙인다(올해면 "M. D.").
    expect(texts(within(boxes[0]).getByTestId('lounge-box-text')).map(text => text.props.children))
        .toEqual(['『', '데미안', '』', '독자', '· 11. 25.', reportNew.body]);
    // 대표 감상에 한줄평이 있어도 박스에는 독후감을 보여 주고, 박스 전체로 오해할 좋아요 수는 보여 주지 않는다.
    expect(screen.getByText(otherBox.body!)).toBeOnTheScreen();
    expect(screen.queryByText(otherBox.oneLine!)).toBeNull();
    expect(screen.queryByText(/좋아요/)).toBeNull();
});

test('#148 FR-08 S-70 박스 날짜 줄 대신 닉네임(+내 감상 칩) 줄 끝에 " · 상대 시간"을 작게 muted로 붙이고, 넘치면 시간만 다음 줄로 내려가요', async () => {
    jest.mocked(feedList).mockResolvedValue([
        { ...reportNew, mine: true, bodyWrittenAt: new Date(testNow - 3 * 60_000).toISOString() },
        { ...otherBox, bodyWrittenAt: new Date(testNow - 10_000).toISOString() },
        { ...otherBox, id: 'review-last-year', userBookId: 'user-book-9', bodyWrittenAt: '2025-11-20T01:00:00Z' },
    ]);
    await renderRouter(routes, { initialUrl: '/lounge' });
    const [mine, now, lastYear] = await screen.findAllByHintText(openBox);
    const row = within(mine).getByTestId('lounge-box-nickname');
    // 닉네임 → 내 감상 칩 → 시간이 한 줄(줄바꿈 가능)에 따로 놓여, 넘치면 시간 칸만 다음 줄로 내려간다.
    expect(styleOf(row)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(texts(row).map(text => text.props.children)).toEqual(['독자', '내 감상', '· 3분 전']);
    const time = within(row).getByTestId('lounge-box-time');
    expect(styleOf(time)).toMatchObject({ color: colors.text.muted });
    expect(time.props.numberOfLines).toBeUndefined();
    expect(labelOf(mine)).toBe(`『데미안』, 독자, 내 감상, 3분 전에 쓴 독후감, ${reportNew.body}`);
    expect(within(now).getByTestId('lounge-box-time')).toHaveTextContent('· 방금');
    expect(labelOf(now)).toContain('산책, 방금 쓴 독후감,');
    expect(within(lastYear).getByTestId('lounge-box-time')).toHaveTextContent('· 2025. 11. 20.');
    // 날짜만 따로 둔 줄은 없다.
    expect(screen.queryByText('2026. 11. 25.')).toBeNull();
});

test('#113 FR-08 S-70 S-76 S-72 박스를 누르면 그 책의 공개 감상을 한줄평·독후감으로 나눠 보여 주고 독후감을 누르면 상세로 가요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge' });
    await fireEvent.press(await screen.findByRole('button', { name: boxName }));
    expect(await screen.findByText(oneLine.oneLine!)).toBeOnTheScreen();
    expect(feedUserBook).toHaveBeenCalledWith('user-book-1', expect.anything());
    // #148 감상 화면과 같은 책 정보 줄(제목) → 한줄평 → 독후감(개수) 순서다.
    expect(screen.getAllByRole('header').map(labelOf)).toEqual(['감상 모음', '데미안', '한줄평', '독후감 2개']);
    // 독후감 섹션은 서버 순서를 지키고, 한줄평이 함께 든 예전 감상은 독후감에 한 번만 나온다(한줄평은 상세에서 보인다).
    expect(screen.getAllByHintText(openReport).map(labelOf)).toEqual([reportNewLabel, legacyLabel]);
    expect(screen.queryByText('예전 한줄평')).toBeNull();
    expect(screen.getAllByRole('button', { name: /추천하기, 추천 \d+개$/ })).toHaveLength(3);
    // 한줄평은 상세로 가는 버튼이 아니다. 다른 사람 감상이라 수정·삭제 버튼도 없다.
    expect(within(screen.getByTestId('lounge-one-line')).queryByRole('button', { name: /^한줄평,/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /수정|삭제/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: legacyLabel }));
    // 번호는 S-76에서 받아 둔 감상 모음으로 매긴다.
    expect(await screen.findByRole('header', { name: '독후감 1' })).toBeOnTheScreen();
    expect(feedItem).toHaveBeenCalledWith('review-legacy', expect.anything());
    expect(await screen.findByText(legacy.body!)).toBeOnTheScreen();
    expect(screen.getByText('예전 한줄평')).toBeOnTheScreen();
});

test('#113 FR-09 S-76 좋아요는 감상마다 누르고 취소하며 그 감상에만 반영돼요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
    await fireEvent.press(await screen.findByRole('button', { name: /^한줄평 추천하기,/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^한줄평 추천 취소,/ })).not.toBeDisabled());
    expect(likeReview).toHaveBeenCalledWith('review-one-line');
    expect(screen.getByRole('button', { name: /^한줄평 추천 취소,/ })).toBeSelected();
    expect(screen.getAllByRole('button', { name: /추천 취소, 추천 3개$/ })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: /추천하기, 추천 2개$/ })).toHaveLength(2);
    expect(client.getQueryData<FeedItem[]>(loungeKeys.userBook('user-book-1'))?.map(item => item.likeCount)).toEqual([2, 3, 2]);
    await fireEvent.press(screen.getByRole('button', { name: /^독후감 2 추천하기,/ }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: /추천 취소, 추천 3개$/ })).toHaveLength(2));
    expect(likeReview).toHaveBeenLastCalledWith('review-new');
    await fireEvent.press(screen.getByRole('button', { name: /^한줄평 추천 취소,/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^한줄평 추천하기,/ })).not.toBeDisabled());
    expect(unlikeReview).toHaveBeenCalledWith('review-one-line');
    expect(screen.getAllByRole('button', { name: /추천 취소, 추천 3개$/ })).toHaveLength(1);
});

test('#113 FR-08 S-70 userBookId를 주지 않는 구버전 서버의 박스는 대표 감상 상세를 열어요', async () => {
    jest.mocked(feedList).mockResolvedValue([{ ...reportNew, userBookId: undefined, bodyWrittenAt: undefined }]);
    await renderRouter(routes, { initialUrl: '/lounge' });
    const box = await screen.findByHintText('감상 상세를 열어요');
    expect(labelOf(box)).toBe('『데미안』, 독자, 두 번째로 읽으니 싱클레어가 다르게 보였어요.');
    await fireEvent.press(box);
    // #148 감상 모음이 없어 번호 없이 "독후감"이다.
    expect(await screen.findByRole('header', { name: '독후감' })).toBeOnTheScreen();
    expect(feedItem).toHaveBeenCalledWith('review-new', expect.anything());
    expect(feedUserBook).not.toHaveBeenCalled();
});

test('#113 #92 S-76 404면 삭제됐거나 비공개로 바뀐 감상이라고 알리고 라운지 목록을 다시 받아요', async () => {
    jest.mocked(feedUserBook).mockRejectedValue(notFound());
    client.setQueryData(loungeKeys.feed, [reportNew, otherBox]);
    await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
    expect(await screen.findByText(removedMessage)).toBeOnTheScreen();
    await waitFor(() => expect(client.getQueryState(loungeKeys.feed)?.isInvalidated).toBe(true));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByRole('button', { name: /추천/ })).toBeNull();
    // 404를 받은 감상 모음은 같은 요청을 되풀이하지 않는다.
    expect(feedUserBook).toHaveBeenCalledTimes(1);
});

test('#113 #92 S-76 S-70 박스를 열었는데 404면 돌아간 라운지에서 그 박스가 사라져요', async () => {
    jest.mocked(feedUserBook).mockRejectedValue(notFound());
    jest.mocked(feedList).mockResolvedValueOnce([reportNew, otherBox]).mockResolvedValue([otherBox]);
    await renderRouter(stackRoutes, { initialUrl: '/lounge' });
    await fireEvent.press(await screen.findByRole('button', { name: boxName }));
    expect(await screen.findByText(removedMessage)).toBeOnTheScreen();
    await waitFor(() => expect(feedList).toHaveBeenCalledTimes(2));
    await act(async () => router.back());
    await waitFor(() => expect(screen.queryByRole('button', { name: boxName })).toBeNull());
});

test('#113 FR-09 S-76 좋아요가 404면 그 감상을 알리고 감상 모음을 다시 받아 남은 감상만 보여 줘요', async () => {
    jest.mocked(likeReview).mockRejectedValue(notFound());
    jest.mocked(feedUserBook).mockResolvedValueOnce([reportNew, oneLine, legacy]).mockResolvedValue([reportNew, legacy]);
    await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
    await fireEvent.press(await screen.findByRole('button', { name: /^한줄평 추천하기,/ }));
    await waitFor(() => expect(feedUserBook).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(oneLine.oneLine!)).toBeNull());
    expect(screen.queryByText('한줄평')).toBeNull();
    expect(screen.getByText(reportNew.body!)).toBeOnTheScreen();
});

describe('#113 #92 S-76 새로고침', () => {
    test('상세에서 돌아오면 다시 받고, 처음 열 때는 한 번만 받아요', async () => {
        jest.mocked(feedUserBook).mockResolvedValueOnce([reportNew, oneLine, legacy]).mockResolvedValue([reportNew, legacy]);
        await renderRouter(stackRoutes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByText(oneLine.oneLine!)).toBeOnTheScreen();
        expect(feedUserBook).toHaveBeenCalledTimes(1);
        await fireEvent.press(screen.getByRole('button', { name: reportNewLabel }));
        expect(await screen.findByRole('header', { name: '독후감 2' })).toBeOnTheScreen();
        await act(async () => router.back());
        await waitFor(() => expect(feedUserBook).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByText(oneLine.oneLine!)).toBeNull());
    });

    test('아래로 당기면 서버에서 다시 받아요', async () => {
        jest.mocked(feedUserBook).mockResolvedValueOnce([reportNew, oneLine, legacy]).mockResolvedValue([reportNew, legacy]);
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByText(oneLine.oneLine!)).toBeOnTheScreen();
        expect(pull()).toMatchObject({ refreshing: false, accessibilityLabel: '감상 모음 새로고침' });
        await act(async () => pull().onRefresh?.());
        await waitFor(() => expect(screen.queryByText(oneLine.oneLine!)).toBeNull());
        expect(feedUserBook).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(pull().refreshing).toBe(false));
    });

    test('다시 받는 중에 당겨도 진행 중인 요청을 취소하지 않고 그 결과를 기다려요', async () => {
        let resolve!: (value: FeedItem[]) => void;
        jest.mocked(feedUserBook).mockResolvedValueOnce([reportNew, oneLine, legacy])
            .mockImplementationOnce(() => new Promise<FeedItem[]>(done => { resolve = done; }));
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByText(oneLine.oneLine!)).toBeOnTheScreen();
        await act(async () => { void client.refetchQueries({ queryKey: loungeKeys.userBook('user-book-1') }); });
        await waitFor(() => expect(feedUserBook).toHaveBeenCalledTimes(2));
        await act(async () => { pull().onRefresh?.(); });
        expect(pull().refreshing).toBe(true);
        await act(async () => resolve([reportNew]));
        await waitFor(() => expect(pull().refreshing).toBe(false));
        expect(feedUserBook).toHaveBeenCalledTimes(2);
        expect(screen.queryByText(oneLine.oneLine!)).toBeNull();
    });

    test('내 감상을 보낸 동기화가 끝나면 다시 받아요', async () => {
        let synced!: () => void;
        const disconnect = connectLoungeSyncRefresh(client, listener => { synced = listener; return () => {}; });
        jest.mocked(feedUserBook).mockResolvedValueOnce([reportNew, oneLine, legacy]).mockResolvedValue([reportNew, legacy]);
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByText(oneLine.oneLine!)).toBeOnTheScreen();
        await act(async () => synced());
        await waitFor(() => expect(screen.queryByText(oneLine.oneLine!)).toBeNull());
        expect(feedUserBook).toHaveBeenCalledTimes(2);
        disconnect();
    });
});

test('#113 NFR-06 S-76 오프라인이면 요청하지 않고 1초 안에 안내해요', async () => {
    onlineManager.setOnline(false);
    jest.mocked(NetInfo.fetch).mockImplementation(() => new Promise(() => {}));
    await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
    expect(await screen.findByText(offlineMessage, {}, { timeout: 900 })).toBeOnTheScreen();
    expect(feedUserBook).not.toHaveBeenCalled();
});

test('#113 #148 S-76 독후감 카드는 "독후감 N"(쓴 순서) → 미리보기 → 날짜이고 카드 순서는 서버 순서 그대로예요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
    const cards = await screen.findAllByTestId('lounge-report');
    expect(cards.map(card => texts(card).map(text => text.props.children)))
        .toEqual([['독후감 2', reportNew.body, '11. 25.'], ['독후감 1', legacy.body, '10. 1.']]);
    expect(screen.getAllByHintText(openReport).map(labelOf)).toEqual([reportNewLabel, legacyLabel]);
    expect(screen.getByRole('button', { name: '독후감 1 추천하기, 추천 2개' })).toBeOnTheScreen();
    // 감상 화면과 같이 독후감 카드들만 얇은 테두리로 묶는다.
    expect(within(screen.getByTestId('report-group')).getAllByTestId('lounge-report')).toHaveLength(2);
});

test('#148 S-76 쓴 시각을 주지 않는 구버전 서버면 번호 없이 "독후감"과 날짜만 보여 줘요', async () => {
    jest.mocked(feedUserBook).mockResolvedValue([{ ...reportNew, bodyWrittenAt: undefined }, legacy]);
    await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
    const cards = await screen.findAllByTestId('lounge-report');
    expect(cards.map(card => texts(card).map(text => text.props.children)))
        .toEqual([['독후감', reportNew.body], ['독후감', legacy.body, '10. 1.']]);
    expect(screen.queryByText(/^독후감 \d/)).toBeNull();
    expect(screen.getByRole('button', { name: '10월 1일 독후감 추천하기, 추천 2개' })).toBeOnTheScreen();
});

// #124 S-71은 자동완성에서 고른 책 하나(query: 목록을 만든 검색어, bookKey, title)를 연다.
const s71 = (bookKey: string, title = '데미안', query = '데미안') =>
    `/lounge/search?query=${encodeURIComponent(query)}&bookKey=${encodeURIComponent(bookKey)}&title=${encodeURIComponent(title)}`;
const demianKey = 'isbn:9788937460449';

describe('#113 #124 FR-16 S-71 고른 책 묶음', () => {
    const coverUrl = 'https://image.example.com/demian.jpg';
    const r1 = { ...reportNew, publishedAt: '2026-11-24T15:30:00Z' };
    const r2: FeedItem = { ...base, id: 'review-walk', userBookId: 'user-book-3', nickname: '산책', oneLine: '산책하며 읽은 책', body: null,
        bodyWrittenAt: null, publishedAt: '2026-11-20T00:00:00Z', likeCount: 9, coverUrl };
    const r3 = { ...legacy, publishedAt: '2026-10-01T00:00:00Z' };
    const r4: FeedItem = { ...base, id: 'review-old', nickname: '옛 독자', oneLine: null, body: '예전 서버의 감상이에요.',
        publishedAt: '2026-09-01T00:00:00Z', likeCount: 0 };
    const r5 = { ...oneLine, publishedAt: null };
    const groups: BookReviewSearchResponse = [
        { bookKey: demianKey, bookTitle: '데미안', bookAuthor: '헤르만 헤세', isbn: '9788937460449', reviews: [r1, r2, r3, r4, r5] },
        { bookKey: 'text:other', bookTitle: '데미안', bookAuthor: '다른 저자',
            reviews: [{ ...r2, id: 'review-other-book', userBookId: 'user-book-9', nickname: '다른 독자', likeCount: 99, coverUrl: null }] },
    ];
    // S-71 박스는 책 제목 없이 닉네임 → 감상 → 날짜 → (#148) 그 사람 공개 감상의 좋아요 합계 순서로 읽는다.
    // 독자는 r1·r3·r5(각 2개)를 써서 6개다.
    const readerBox = '독자, 11월 25일에 쓴 독후감, 두 번째로 읽으니 싱클레어가 다르게 보였어요., 좋아요 6개';
    const walkBox = '산책, 산책하며 읽은 책, 좋아요 9개';
    const otherBookBox = '다른 독자, 산책하며 읽은 책, 좋아요 99개';
    const oldRow = '데미안 · 옛 독자님의 감상 보기, 좋아요 0개';
    // 박스(감상 모음을 여는 힌트)와 예전 응답의 감상 한 줄("…님의 감상 보기")을 화면 순서대로 모은다.
    const searchRows = () => screen.getAllByRole('button').filter(button =>
        button.props.accessibilityHint === openBox || /님의 감상 보기/.test(button.props.accessibilityLabel ?? ''));
    const selectedOrders = () => ({
        latest: screen.getAllByRole('radio', { name: '최신순' }).map(radio => radio.props.accessibilityState?.selected),
        likes: screen.getAllByRole('radio', { name: '좋아요 많은 순' }).map(radio => radio.props.accessibilityState?.selected),
    });
    beforeEach(() => { jest.mocked(searchBookReviews).mockResolvedValue(groups); });

    test('고른 책 묶음 하나만 책 정보(표지·제목·저자·ISBN), 구분선, "N명의 감상", 카드 모양 박스 순서로 보여 줘요', async () => {
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        const group = await screen.findByTestId('book-group');
        expect(screen.getAllByTestId('book-group')).toHaveLength(1);
        // #148 감상 화면과 같은 책 정보 줄(BookHeader)이다.
        const header = within(group).getByTestId('book-group-header');
        expect(styleOf(header)).toMatchObject({ flexDirection: 'row' });
        // 묶음 표지는 coverUrl이 있는 첫 감상(산책)의 것이다.
        expect(within(header).getByTestId('liked-cover-image')).toHaveProp('source', { uri: coverUrl });
        expect(styleOf(within(header).getByTestId('liked-cover-image'))).toMatchObject({ width: 44, height: 66 });
        expect(texts(within(group).getByTestId('book-group-header-text')).map(text => text.props.children))
            .toEqual(['데미안', '헤르만 헤세 · ISBN 9788937460449']);
        expect(styleOf(within(group).getByTestId('book-group-divider'))).toMatchObject({ height: 1, backgroundColor: colors.line.border });
        // N은 박스 수(사람 수)다. 독자의 감상 3개는 한 박스, 산책 1개, 예전 응답 1개 → 3명.
        expect(within(group).getByRole('header', { name: '3명의 감상' })).toBeOnTheScreen();
        // 같은 검색어 결과의 다른 책 묶음은 보여 주지 않는다.
        expect(searchRows().map(labelOf)).toEqual([readerBox, walkBox, oldRow]);
        expect(screen.queryByText('다른 저자')).toBeNull();
        // 검색 결과 문구는 두지 않는다.
        expect(screen.queryByText(/검색 결과/)).toBeNull();
        // 박스에는 표지와 책 제목이 없고, 박스와 예전 응답의 감상은 #148 감상 화면의 독후감 카드와 같은 흰 카드다.
        const cardStyle = { borderRadius: radii.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.brand.sand, backgroundColor: colors.surface.card };
        for (const row of searchRows()) {
            expect(styleOf(row)).toMatchObject(cardStyle);
            expect(within(row).queryByTestId('book-cover-image')).toBeNull();
            expect(within(row).queryByTestId('book-cover-default')).toBeNull();
        }
        const readerText = within(screen.getByRole('button', { name: readerBox })).getByTestId('lounge-box-text');
        expect(texts(readerText).map(text => text.props.children)).toEqual(['독자', '· 11. 25.', r1.body]);
        // 대표는 가장 최근에 쓴 독후감이고, 산책은 독후감이 없어 한줄평이다.
        expect(screen.queryByText(r3.body!)).toBeNull();
        expect(screen.queryByText(r5.oneLine!)).toBeNull();
    });

    test('표지가 없는 책을 고르면 #148 책 아이콘 칸과 그 책의 박스만 보여 줘요', async () => {
        await renderRouter(routes, { initialUrl: s71('text:other') });
        const group = await screen.findByTestId('book-group');
        expect(within(group).getByTestId('liked-cover-default', hidden)).toBeOnTheScreen();
        expect(within(group).getByRole('header', { name: '1명의 감상' })).toBeOnTheScreen();
        expect(searchRows().map(labelOf)).toEqual([otherBookBox]);
    });

    test('정렬 버튼은 "N명의 감상" 옆에 있고 기본은 최신순이에요', async () => {
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        const row = within(await screen.findByTestId('book-group')).getByTestId('book-group-count-row');
        // 좁은 화면이나 큰 글씨에서는 버튼이 제목 아래 줄로 내려간다.
        expect(styleOf(row)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
        expect(within(row).getByRole('radio', { name: '최신순' })).toBeOnTheScreen();
        expect(within(row).getByRole('radio', { name: '좋아요 많은 순' })).toBeOnTheScreen();
        expect(screen.getByLabelText('감상 정렬')).toBeOnTheScreen();
        expect(selectedOrders()).toEqual({ latest: [true], likes: [false] });
    });

    test('정렬을 바꾸면 고른 책 묶음 안 박스 순서만 바뀌어요', async () => {
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        await screen.findByTestId('book-group');
        expect(searchRows().map(labelOf)).toEqual([readerBox, walkBox, oldRow]);
        await fireEvent.press(screen.getByRole('radio', { name: '좋아요 많은 순' }));
        expect(selectedOrders()).toEqual({ latest: [false], likes: [true] });
        // 산책 9개 > 독자 2+2+2=6개 > 옛 독자 0개.
        expect(searchRows().map(labelOf)).toEqual([walkBox, readerBox, oldRow]);
        await fireEvent.press(screen.getByRole('radio', { name: '최신순' }));
        expect(selectedOrders()).toEqual({ latest: [true], likes: [false] });
        expect(searchRows().map(labelOf)).toEqual([readerBox, walkBox, oldRow]);
    });

    test('#148 FR-09 사람 줄 오른쪽에 그 사람이 이 책에 쓴 공개 감상(한줄평+독후감)의 좋아요 합계를 좋아요한 감상과 같은 하트 숫자로 보여 줘요', async () => {
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        await screen.findByTestId('book-group');
        const [reader, walk] = screen.getAllByHintText(openBox);
        // 하트 숫자는 글 칸 오른쪽(박스 안 마지막)에 있고, 스크린리더는 박스 문구 끝에 "좋아요 N개"로 읽는다.
        const likes = within(reader).getByTestId('lounge-box-likes', hidden);
        expect(within(likes).getByText('6', hidden)).toBeOnTheScreen();
        expect(styleOf(within(reader).getByTestId('lounge-box-likes-icon', hidden))).toMatchObject({ color: colors.state.error });
        expect(labelOf(reader)).toMatch(/, 좋아요 6개$/);
        expect(within(within(walk).getByTestId('lounge-box-likes', hidden)).getByText('9', hidden)).toBeOnTheScreen();
        // 예전 응답의 감상 한 줄도 같은 하트 숫자이고, 0개면 빈 하트(muted)다.
        const old = screen.getByRole('button', { name: oldRow });
        expect(within(within(old).getByTestId('like-count-view', hidden)).getByText('0', hidden)).toBeOnTheScreen();
        const outline = within(old).getByTestId('like-count-view-icon', hidden);
        expect(styleOf(outline)).toMatchObject({ color: colors.text.muted });
        // 채운 하트와 빈 하트는 글리프(모양)도 다르다.
        expect(String(outline.props.children)).not.toBe(String(within(reader).getByTestId('lounge-box-likes-icon', hidden).props.children));
    });

    test('#148 FR-08 S-71 사람 줄은 날짜 줄 대신 닉네임(+내 감상 칩) 줄 끝에 " · 상대 시간"을 작게 muted로 붙이고, 넘치면 시간만 다음 줄로 내려가요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue([{ ...groups[0],
            reviews: [{ ...r1, mine: true, bodyWrittenAt: new Date(testNow - 2 * 3_600_000).toISOString() }] }]);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        const box = await screen.findByHintText(openBox);
        const row = within(box).getByTestId('lounge-box-nickname');
        expect(styleOf(row)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
        expect(texts(row).map(text => text.props.children)).toEqual(['독자', '내 감상', '· 2시간 전']);
        expect(styleOf(within(row).getByTestId('lounge-box-time'))).toMatchObject({ color: colors.text.muted });
        expect(labelOf(box)).toBe(`독자, 내 감상, 2시간 전에 쓴 독후감, ${r1.body}, 좋아요 2개`);
    });

    test('#148 FR-09 좋아요가 하나도 없는 사람 줄은 빈 하트(muted)와 0을 보여 주고 "좋아요 0개"로 읽어요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue([{ ...groups[0], reviews: [{ ...r2, likeCount: 0 }] }]);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        const box = await screen.findByHintText(openBox);
        expect(within(within(box).getByTestId('lounge-box-likes', hidden)).getByText('0', hidden)).toBeOnTheScreen();
        expect(styleOf(within(box).getByTestId('lounge-box-likes-icon', hidden))).toMatchObject({ color: colors.text.muted });
        expect(labelOf(box)).toBe('산책, 산책하며 읽은 책, 좋아요 0개');
    });

    test('#148 FR-09 S-76에서 내가 좋아요를 누르고 돌아오면 기존 캐시 갱신 흐름으로 사람 줄 합계가 바뀌어요', async () => {
        jest.mocked(feedUserBook).mockResolvedValue([r2]);
        await renderRouter(stackRoutes, { initialUrl: s71(demianKey) });
        await fireEvent.press(await screen.findByRole('button', { name: walkBox }));
        jest.mocked(likeReview).mockResolvedValue({ likeCount: 10, likedByMe: true });
        await fireEvent.press(await screen.findByRole('button', { name: '한줄평 추천하기, 추천 9개' }));
        await waitFor(() => expect(screen.getByRole('button', { name: '한줄평 추천 취소, 추천 10개' })).not.toBeDisabled());
        expect(likeReview).toHaveBeenCalledWith('review-walk');
        jest.mocked(searchBookReviews).mockResolvedValue([{ ...groups[0], reviews: [r1, { ...r2, likeCount: 10, likedByMe: true }, r3, r4, r5] }]);
        await act(async () => router.back());
        expect(await screen.findByRole('button', { name: '산책, 산책하며 읽은 책, 좋아요 10개' })).toBeOnTheScreen();
    });

    test('박스는 S-76, userBookId가 없는 예전 감상은 S-72로 가요', async () => {
        await renderRouter(stackRoutes, { initialUrl: s71(demianKey) });
        await fireEvent.press(await screen.findByRole('button', { name: walkBox }));
        await waitFor(() => expect(feedUserBook).toHaveBeenCalledWith('user-book-3', expect.anything()));
        expect(await screen.findByRole('button', { name: /^한줄평 추천하기,/ })).toBeOnTheScreen();
        await act(async () => router.back());
        await fireEvent.press(await screen.findByRole('button', { name: oldRow }));
        expect(await screen.findByText('감상 상세')).toBeOnTheScreen();
        expect(feedItem).toHaveBeenCalledWith('review-old', expect.anything());
    });

    test('#148 내가 쓴 박스는 닉네임 오른쪽에 좋아요한 감상과 같은 "내 감상" 칩을 붙여요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue([{ ...groups[0], reviews: [{ ...r1, mine: true }] }]);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        const box = await screen.findByHintText(openBox);
        expect(labelOf(box)).toBe('독자, 내 감상, 11월 25일에 쓴 독후감, 두 번째로 읽으니 싱클레어가 다르게 보였어요., 좋아요 2개');
        const nickname = within(box).getByTestId('lounge-box-nickname');
        expect(styleOf(nickname)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
        expect(texts(nickname)[0]).toHaveTextContent(/^독자$/);
        expect(within(nickname).getByTestId('mine-chip')).toHaveTextContent('내 감상');
        expect(styleOf(within(nickname).getByTestId('mine-chip'))).toMatchObject(StyleSheet.flatten(reviewStyles.chip) as never);
        expect(within(box).queryByText(/\(내 감상\)/)).toBeNull();
    });

    test('#148 userBookId가 없는 예전 응답의 내 감상도 닉네임 옆에 같은 "내 감상" 칩을 붙여요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue([{ ...groups[0], reviews: [{ ...r4, mine: true }] }]);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        const row = await screen.findByRole('button', { name: '데미안 · 옛 독자님의 감상 보기, 내 감상, 좋아요 0개' });
        expect(within(row).getByText(/^옛 독자$/)).toBeOnTheScreen();
        expect(within(row).getByTestId('lounge-review-row-badge')).toHaveTextContent('내 감상');
        expect(within(row).queryByText(/\(내 감상\)/)).toBeNull();
    });
});

describe('#113 #124 FR-16 S-71 맨 위 검색창', () => {
    // 스택에서는 라운지 화면이 남아 있으므로 마지막 검색창이 S-71의 것이다.
    const s71Input = () => screen.getAllByLabelText('책 이름').at(-1)!;
    const typeInto = async (input: Node, text: string) => {
        await fireEvent(input, 'focus');
        await fireEvent.changeText(input, text);
    };
    // 최신순이면 최근 독자 → 인기 독자, 좋아요 많은 순이면 인기 독자 → 최근 독자다.
    const sortGroups: BookReviewSearchResponse = [
        { bookKey: demianKey, bookTitle: '데미안', bookAuthor: '헤르만 헤세', reviews: [
            { ...oneLine, id: 'review-recent', userBookId: 'user-book-recent', nickname: '최근 독자', publishedAt: '2026-11-24T00:00:00Z', likeCount: 0 },
            { ...oneLine, id: 'review-popular', userBookId: 'user-book-popular', nickname: '인기 독자', publishedAt: '2026-10-01T00:00:00Z', likeCount: 9 },
        ] },
        { bookKey: 'text:revised', bookTitle: '데미안 개정판', bookAuthor: '헤르만 헤세', reviews: [
            { ...oneLine, id: 'review-revised-recent', userBookId: 'user-book-r1', nickname: '최근 독자', publishedAt: '2026-11-23T00:00:00Z', likeCount: 0 },
            { ...oneLine, id: 'review-revised-popular', userBookId: 'user-book-r2', nickname: '인기 독자', publishedAt: '2026-09-01T00:00:00Z', likeCount: 7 },
        ] },
    ];
    const boxOrder = () => screen.getAllByHintText(openBox).map(box => texts(within(box).getByTestId('lounge-box-text'))[0].props.children);
    const latestSelected = () => screen.getByRole('radio', { name: '최신순' }).props.accessibilityState?.selected;

    test('라운지에서 책을 고르면 S-71 검색창이 그 책의 제목으로 채워지고, 여기서 다른 책을 고르면 같은 화면에서 바뀌며 뒤로 가기는 라운지로 가요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue(sortGroups);
        await renderRouter(stackRoutes, { initialUrl: '/lounge' });
        await typeInto(await screen.findByLabelText('책 이름'), '데미');
        await fireEvent.press(await screen.findByRole('button', { name: '데미안, 헤르만 헤세, 2명의 감상' }));
        expect(await screen.findByText('2명의 감상')).toBeOnTheScreen();
        expect(s71Input()).toHaveProp('value', '데미안');
        expect(screen.getByRole('header', { name: '데미안' })).toBeOnTheScreen();
        await typeInto(s71Input(), '데미');
        await fireEvent.press(await screen.findByRole('button', { name: '데미안 개정판, 헤르만 헤세, 2명의 감상' }));
        expect(await screen.findByRole('header', { name: '데미안 개정판' })).toBeOnTheScreen();
        expect(screen.queryByRole('header', { name: '데미안' })).toBeNull();
        expect(s71Input()).toHaveProp('value', '데미안 개정판');
        // 다른 책을 골라도 화면을 쌓지 않으므로 한 번 뒤로 가면 라운지다.
        await act(async () => router.back());
        expect(await screen.findByText('최근 공개 감상')).toBeOnTheScreen();
        expect(router.canGoBack()).toBe(false);
    });

    test('같은 책을 다시 고르면 결과를 다시 받아 오고 고른 정렬은 그대로예요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValueOnce(sortGroups)
            .mockResolvedValue([{ ...sortGroups[0], reviews: [sortGroups[0].reviews[1]] }]);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        await screen.findByText('2명의 감상');
        expect(searchBookReviews).toHaveBeenCalledTimes(1);
        await fireEvent.press(screen.getByRole('radio', { name: '좋아요 많은 순' }));
        await typeInto(s71Input(), '데미안');
        await fireEvent.press(await screen.findByRole('button', { name: '데미안, 헤르만 헤세, 1명의 감상' }));
        expect(await screen.findByText('1명의 감상')).toBeOnTheScreen();
        expect(s71Input()).toHaveProp('value', '데미안');
        expect(latestSelected()).toBe(false);
    });

    test('다른 책을 고르면 정렬을 최신순으로 되돌려요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue(sortGroups);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        await screen.findByText('2명의 감상');
        expect(boxOrder()).toEqual(['최근 독자', '인기 독자']);
        await fireEvent.press(screen.getByRole('radio', { name: '좋아요 많은 순' }));
        expect(boxOrder()).toEqual(['인기 독자', '최근 독자']);
        await typeInto(s71Input(), '데미안 개정');
        await fireEvent.press(await screen.findByRole('button', { name: '데미안 개정판, 헤르만 헤세, 2명의 감상' }));
        expect(await screen.findByRole('header', { name: '데미안 개정판' })).toBeOnTheScreen();
        expect(latestSelected()).toBe(true);
        expect(boxOrder()).toEqual(['최근 독자', '인기 독자']);
    });
});

test('#113 #124 FR-16 S-70 책을 골라 결과 화면으로 넘어가면 라운지 검색창을 비워요', async () => {
    jest.mocked(searchBookReviews).mockResolvedValue([{ bookKey: demianKey, bookTitle: '데미안', bookAuthor: '헤르만 헤세', reviews: [reportNew] }]);
    await renderRouter(stackRoutes, { initialUrl: '/lounge' });
    const input = await screen.findByLabelText('책 이름');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '데미안');
    await fireEvent.press(await screen.findByRole('button', { name: '데미안, 헤르만 헤세, 1명의 감상' }));
    expect(await screen.findByText('1명의 감상')).toBeOnTheScreen();
    await act(async () => router.back());
    expect(await screen.findByLabelText('책 이름')).toHaveProp('value', '');
    expect(screen.queryByRole('button', { name: '책 감상 검색' })).toBeNull();
});

describe('#113 S-70 S-76 책 표지', () => {
    const coverUrl = 'https://image.example.com/demian.jpg';

    test('S-70 박스 왼쪽에 책 표지를 보여 주고, 표지가 없으면 책장의 기본 표지를 보여 줘요', async () => {
        jest.mocked(feedList).mockResolvedValue([{ ...reportNew, coverUrl }, { ...otherBox, coverUrl: null }]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        const [withCover, withoutCover] = await screen.findAllByHintText(openBox);
        expect(within(withCover).getByTestId('book-cover-image')).toHaveProp('source', { uri: coverUrl });
        expect(within(withCover).queryByTestId('book-cover-default')).toBeNull();
        expect(within(withoutCover).queryByTestId('book-cover-image')).toBeNull();
        expect(within(withoutCover).getByTestId('book-cover-default')).toHaveTextContent(otherBox.genre);
    });

    test('S-70 표지를 불러오지 못하면 기본 표지로 바꿔요', async () => {
        jest.mocked(feedList).mockResolvedValue([{ ...reportNew, coverUrl }]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        const box = await screen.findByRole('button', { name: boxName });
        await fireEvent(within(box).getByTestId('book-cover-image'), 'error');
        expect(within(box).queryByTestId('book-cover-image')).toBeNull();
        expect(within(box).getByTestId('book-cover-default')).toBeOnTheScreen();
    });

    test('S-76 위쪽 책 정보 줄에 책 표지를 한 번 보여 줘요', async () => {
        jest.mocked(feedUserBook).mockResolvedValue([{ ...reportNew, coverUrl }, { ...oneLine, coverUrl }]);
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByTestId('liked-cover-image')).toHaveProp('source', { uri: coverUrl });
        expect(screen.getAllByTestId('liked-cover-image')).toHaveLength(1);
    });

    test('S-76 표지를 주지 않는 구버전 서버면 #148 감상 화면과 같은 책 아이콘 칸을 보여 줘요', async () => {
        jest.mocked(feedUserBook).mockResolvedValue([reportNew, oneLine]);
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByTestId('liked-cover-default', hidden)).toBeOnTheScreen();
        expect(screen.queryByTestId('liked-cover-image')).toBeNull();
    });
});

describe('#113 S-70 S-71 S-76 표지 왼쪽·글 오른쪽 배치', () => {
    const longTitle = '데미안: 에밀 싱클레어의 젊은 날 이야기 완역 개정판';
    const longItem: FeedItem = { ...reportNew, nickname: '아주긴닉네임을가진독자님', bookTitle: longTitle, body: '긴 독후감 '.repeat(200), coverUrl: null };
    const expectScalableWrapping = (node: Node) => {
        // 글 칸은 표지 옆 남은 너비만 쓰고(flex 1, minWidth 0) 그 안에서 줄바꿈한다.
        expect(styleOf(node)).toMatchObject({ flex: 1, minWidth: 0 });
        for (const text of texts(node)) {
            // 큰 글씨 설정을 막지 않는다.
            expect(text.props.allowFontScaling).not.toBe(false);
            expect(text.props.maxFontSizeMultiplier).toBeUndefined();
        }
    };

    test('S-70 박스는 왼쪽 작은 표지(책장 2:3 비율), 오른쪽 칸에 『제목』, 닉네임 · 쓴 때, 감상을 세로로 두고 긴 글도 칸 안에서 줄바꿈해요', async () => {
        jest.mocked(feedList).mockResolvedValue([longItem]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        const box = await screen.findByHintText(openBox);
        expect(styleOf(box)).toMatchObject({ flexDirection: 'row' });
        expect(styleOf(within(box).getByTestId('book-cover-default'))).toMatchObject({ width: 44, height: 66 });
        const column = within(box).getByTestId('lounge-box-text');
        expectScalableWrapping(column);
        const [open, title, close, nickname, date, preview] = texts(column);
        expect([open, title, close].map(text => text.props.children)).toEqual(['『', longTitle, '』']);
        expect(nickname).toHaveTextContent('아주긴닉네임을가진독자님');
        // 닉네임·날짜는 줄 수를 제한하지 않아 잘리지 않고, 감상은 앞부분 3줄로 줄인다.
        for (const text of [nickname, date]) expect(text.props.numberOfLines).toBeUndefined();
        expect(preview.props.numberOfLines).toBe(3);
        expect(date).toHaveTextContent('· 11. 25.');
    });

    test('S-70 스크린리더는 『제목』 → 닉네임 → 쓴 때 → 감상 순서로 읽고, 긴 감상은 앞부분만 읽어요', async () => {
        jest.mocked(feedList).mockResolvedValue([longItem, { ...reportNew, userBookId: undefined, mine: true }]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        const box = await screen.findByHintText(openBox);
        expect(labelOf(box)).toBe(`『${longTitle}』, 아주긴닉네임을가진독자님, 11월 25일에 쓴 독후감, ${previewText(longItem.body!)}`);
        const mineBox = screen.getByHintText('감상 상세를 열어요');
        expect(labelOf(mineBox)).toBe(`『데미안』, 독자, 내 감상, 11월 25일에 쓴 독후감, ${reportNew.body}`);
        // #148 제목 옆 "(내 감상)" 글자 대신 닉네임 오른쪽에 "내 감상" 칩을 둔다.
        expect(within(mineBox).queryByText(/\(내 감상\)/)).toBeNull();
        expect(within(within(mineBox).getByTestId('lounge-box-nickname')).getByTestId('mine-chip')).toHaveTextContent('내 감상');
        expect(within(screen.getByHintText(openBox)).queryByTestId('mine-chip')).toBeNull();
    });

    test('S-71 검색 박스는 표지 없이 글 칸만 두고 칸 안에서 줄바꿈하며, 묶음 제목은 잘리지 않고 줄바꿈해요', async () => {
        jest.mocked(searchBookReviews).mockResolvedValue([{ bookKey: 'text:long', bookTitle: longTitle, bookAuthor: '헤르만 헤세', reviews: [longItem] }]);
        await renderRouter(routes, { initialUrl: s71('text:long', longTitle) });
        const box = await screen.findByHintText(openBox);
        expect(styleOf(box)).toMatchObject({ flexDirection: 'row' });
        const column = within(box).getByTestId('lounge-box-text');
        expectScalableWrapping(column);
        expect(texts(column)[0]).toHaveTextContent('아주긴닉네임을가진독자님');
        const header = screen.getByTestId('book-group-header-text');
        expectScalableWrapping(header);
        // #148 묶음 제목은 감상 화면 책 정보 줄과 같이 줄이지 않고 여러 줄로 늘어난다.
        const [groupTitle] = texts(header);
        expect(groupTitle).toHaveTextContent(longTitle);
        expect(groupTitle.props.numberOfLines).toBeUndefined();
        expect(groupTitle.props.accessibilityRole).toBe('header');
    });

    test('S-76 위쪽은 #148 감상 화면과 같은 책 정보 줄: 왼쪽 표지, 오른쪽 칸에 제목, 저자, 작성자 닉네임과 "내 감상" 칩을 두고 줄바꿈해요', async () => {
        jest.mocked(feedUserBook).mockResolvedValue([{ ...longItem, mine: true }, oneLine]);
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        const column = await screen.findByTestId('user-book-header-text');
        expectScalableWrapping(column);
        const [title, author, nickname, chip] = texts(column);
        expect(title).toHaveTextContent(longTitle);
        expect(title.props.numberOfLines).toBeUndefined();
        expect(author).toHaveTextContent('헤르만 헤세');
        expect(nickname).toHaveTextContent(/^아주긴닉네임을가진독자님$/);
        expect(nickname).toHaveProp('accessibilityLabel', '작성자 아주긴닉네임을가진독자님');
        expect(chip).toHaveProp('testID', 'mine-chip');
        expect(chip).toHaveTextContent('내 감상');
        expect(styleOf(screen.getByTestId('liked-cover-default', hidden))).toMatchObject({ width: 44, height: 66 });
        expect(styleOf(screen.getByTestId('user-book-header'))).toMatchObject({ flexDirection: 'row' });
    });
});

describe('#113 S-70 S-76 『제목』 줄(BracketTitle)', () => {
    const longTitle = '데미안: 에밀 싱클레어의 젊은 날 이야기 완역 개정판';
    const indentFor = (fontSize: number) => openingBracketIndent(fontSize, Dimensions.get('window').fontScale, true);
    const pieces = (root: Node) => ({
        row: root,
        open: within(root).getByTestId('bracket-open'),
        title: within(root).getByTestId('bracket-title'),
        close: within(root).getByTestId('bracket-close'),
    });

    test('S-70 박스는 한 줄 안에 『, 제목, 』을 두고 『만 당기며, 제목만 1줄로 줄여요', async () => {
        jest.mocked(feedList).mockResolvedValue([{ ...reportNew, bookTitle: longTitle, mine: true }]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        const box = await screen.findByHintText(openBox);
        const { row, open, title, close } = pieces(within(box).getByLabelText(`『${longTitle}』`));
        expect(styleOf(row)).toMatchObject({ flexDirection: 'row' });
        // 『만 Noto Sans KR의 빈 공간만큼 왼쪽으로 당기고, 나머지는 당기지 않는다.
        expect(styleOf(open).marginLeft).toBe(-indentFor(16));
        for (const text of [title, close]) expect(styleOf(text).marginLeft).toBeUndefined();
        // 제목만 줄어들고 1줄을 넘으면 …으로 줄인다. 』는 줄지 않아 항상 보인다.
        expect(styleOf(title)).toMatchObject({ flexShrink: 1 });
        expect(title.props).toMatchObject({ numberOfLines: 1, ellipsizeMode: 'tail' });
        for (const text of [open, close]) {
            expect(styleOf(text)).toMatchObject({ flexShrink: 0 });
            expect(text.props.numberOfLines).toBeUndefined();
        }
        // #148 "(내 감상)" 글자는 제목 줄에 두지 않는다.
        expect(within(row).queryByText(/내 감상/)).toBeNull();
    });

    test('#148 S-76 위쪽은 『』 없이 제목만 머리글로 읽고, 내 감상이 아니면 "내 감상" 칩을 두지 않아요', async () => {
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByRole('header', { name: '데미안' })).toBeOnTheScreen();
        expect(screen.queryByTestId('bracket-open')).toBeNull();
        expect(screen.getByTestId('review-book-byline')).toHaveTextContent('독자');
        expect(screen.queryByText(/내 감상/)).toBeNull();
    });

    test('Noto Sans KR을 불러오지 못했으면 『를 당기지 않아요', async () => {
        jest.mocked(isLoaded).mockReturnValue(false);
        await renderRouter(routes, { initialUrl: '/lounge' });
        const [box] = await screen.findAllByHintText(openBox);
        expect(styleOf(within(box).getByTestId('bracket-open')).marginLeft).toBe(0);
        // 박스 제목(16sp Medium) 글꼴로 확인한다.
        expect(isLoaded).toHaveBeenCalledWith('NotoSansKR_500Medium');
    });
});

describe('#148 FR-08 S-70 S-71 S-72 S-76 상대 시간 기준 시각', () => {
    // 받은 시각을 모르는 캐시(dataUpdatedAt 0)를 넣고, 다시 받기는 끝나지 않게 해 그 캐시로 그린다.
    const written = new Date(testNow - 5 * 60_000).toISOString();
    const never = () => new Promise<never>(() => undefined);
    const cache = (key: readonly unknown[], data: unknown) => client.setQueryData(key, data, { updatedAt: 0 });

    test('S-70 받은 시각이 0이면 1970년이 아니라 화면을 그린 지금을 기준으로 "5분 전"이에요', async () => {
        jest.mocked(feedList).mockImplementation(never);
        cache(loungeKeys.feed, [{ ...reportNew, bodyWrittenAt: written }]);
        expect(client.getQueryState(loungeKeys.feed)?.dataUpdatedAt).toBe(0);
        await renderRouter(routes, { initialUrl: '/lounge' });
        expect(await screen.findByText('· 5분 전')).toBeOnTheScreen();
    });

    test('S-71 받은 시각이 0이면 지금을 기준으로 "5분 전"이에요', async () => {
        jest.mocked(searchBookReviews).mockImplementation(never);
        cache(loungeKeys.books('데미안'), [{ bookKey: demianKey, bookTitle: '데미안', bookAuthor: '헤르만 헤세',
            reviews: [{ ...reportNew, bodyWrittenAt: written }] }]);
        await renderRouter(routes, { initialUrl: s71(demianKey) });
        expect(await screen.findByText('· 5분 전')).toBeOnTheScreen();
    });

    test('S-76 받은 시각이 0이면 지금을 기준으로 "5분 전"이에요', async () => {
        jest.mocked(feedUserBook).mockImplementation(never);
        cache(loungeKeys.userBook('user-book-1'), [{ ...reportNew, bodyWrittenAt: written }]);
        await renderRouter(routes, { initialUrl: '/lounge/user-books/user-book-1' });
        expect(await screen.findByText('5분 전')).toBeOnTheScreen();
    });

    test('S-72 받은 시각이 0이면 지금을 기준으로 "5분 전"이에요', async () => {
        jest.mocked(feedItem).mockImplementation(never);
        cache(loungeKeys.item('review-new'), { ...reportNew, bodyWrittenAt: written });
        await renderRouter(routes, { initialUrl: '/lounge/review-new' });
        expect(await screen.findByText('5분 전')).toBeOnTheScreen();
    });
});

describe('#148 S-72 독후감 번호는 S-76 감상 모음 캐시만 구독해요', () => {
    test('캐시가 없으면 "독후감", 나중에 감상 모음이 캐시에 채워지면 새로 요청하지 않고 "독후감 2"로 바뀌어요', async () => {
        await renderRouter(routes, { initialUrl: '/lounge/review-new' });
        expect(await screen.findByRole('header', { name: '독후감' })).toBeOnTheScreen();
        await act(async () => { client.setQueryData(loungeKeys.userBook('user-book-1'), [reportNew, oneLine, legacy]); });
        expect(await screen.findByRole('header', { name: '독후감 2' })).toBeOnTheScreen();
        expect(feedUserBook).not.toHaveBeenCalled();
    });

    test('캐시가 있으면 처음부터 "독후감 2"이고, 감상 모음 목록을 무효로 해도 상세가 대신 다시 받지 않아요', async () => {
        client.setQueryData(loungeKeys.userBook('user-book-1'), [reportNew, oneLine, legacy]);
        await renderRouter(routes, { initialUrl: '/lounge/review-new' });
        expect(await screen.findByRole('header', { name: '독후감 2' })).toBeOnTheScreen();
        await act(async () => { await client.invalidateQueries({ queryKey: loungeKeys.userBook('user-book-1') }); });
        expect(feedUserBook).not.toHaveBeenCalled();
        expect(screen.getByRole('header', { name: '독후감 2' })).toBeOnTheScreen();
    });
});
