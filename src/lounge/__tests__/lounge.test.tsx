import { router, Slot, Tabs } from 'expo-router';
import { Dimensions, RefreshControl, StyleSheet, Text, type RefreshControlProps } from 'react-native';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import Lounge from '../../../app/(tabs)/lounge';
import Search from '../../../app/lounge/search';
import Detail from '../../../app/lounge/[id]';
import { feedItem, feedList, feedUserBook, likeReview, searchBookReviews, unlikeReview } from '../../api/endpoints';
import { ApiError } from '../../api/errors';
import type { BookReviewSearchResponse, FeedItem, ReviewLikeResponse } from '../../api/types';
import { colors, radii } from '../../theme';
import { connectLoungeSyncRefresh, loungeKeys, useFeed } from '../queries';

jest.mock('../../api/endpoints', () => ({ feedItem: jest.fn(), feedList: jest.fn(), feedUserBook: jest.fn(), likeReview: jest.fn(), searchBookReviews: jest.fn(), unlikeReview: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: jest.fn() } }));
// #124 검색창 돋보기(@expo/vector-icons)가 글꼴을 불러오지 않게 한다.
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn() }));

const item: FeedItem = {
    id: 'review-1', nickname: '독자', bookTitle: '데미안', bookAuthor: '헤르만 헤세', genre: '소설',
    oneLine: '나를 돌아보는 책', body: '각자의 길을 찾는 이야기가 오래 남았어요.',
    likeCount: 2, likedByMe: false, mine: false,
};
const groups: BookReviewSearchResponse = [
    { bookKey: 'isbn:9788937460449', bookTitle: item.bookTitle, bookAuthor: item.bookAuthor, isbn: '9788937460449', reviews: [item] },
    { bookKey: 'text:other', bookTitle: item.bookTitle, bookAuthor: '다른 저자', reviews: [{ ...item, id: 'review-2', nickname: '산책' }] },
];
let client: QueryClient;
const routes = {
    _layout: () => <QueryClientProvider client={client}><Slot /></QueryClientProvider>,
    '(tabs)/lounge': Lounge,
    'lounge/search': Search,
    'lounge/[id]': Detail,
    'ranking/index': () => <Text>독서왕 랭킹 화면</Text>,
};
const offlineMessage = '인터넷에 연결되어 있지 않아요. 연결되면 다시 시도해 주세요.';
// #124 S-71은 자동완성에서 고른 책 하나(query·bookKey·title)를 연다.
const s71 = (query: string, bookKey: string, title = query) =>
    `/lounge/search?query=${encodeURIComponent(query)}&bookKey=${encodeURIComponent(bookKey)}&title=${encodeURIComponent(title)}`;
const demianUrl = s71('데미안', 'isbn:9788937460449');
beforeEach(() => {
    jest.resetAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    onlineManager.setOnline(true);
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true, isInternetReachable: true } as NetInfoState);
    jest.mocked(feedList).mockResolvedValue([item]);
    jest.mocked(searchBookReviews).mockResolvedValue(groups);
    jest.mocked(feedItem).mockResolvedValue(item);
    jest.mocked(likeReview).mockResolvedValue({ likeCount: 3, likedByMe: true });
    jest.mocked(unlikeReview).mockResolvedValue({ likeCount: 2, likedByMe: false });
});
afterEach(() => { client.clear(); onlineManager.setOnline(true); });

test('FR-15 S-70 #124 #156 독서왕 랭킹은 제목 "라운지" 오른쪽의 [트로피 랭킹] 칩(높이 40dp, 누르는 영역 44dp 이상)으로 열어요', async () => {
    jest.mocked(feedList).mockResolvedValue([]);
    await renderRouter(routes, { initialUrl: '/lounge' });
    const title = await screen.findByRole('header', { name: '라운지' });
    // 제목과 같은 줄에 하나만 있고, 스크린리더는 "독서왕 랭킹"으로 읽는다.
    const ranking = within(title.parent!).getByRole('button', { name: '독서왕 랭킹' });
    expect(ranking).toHaveProp('testID', 'lounge-ranking');
    expect(screen.getAllByRole('button', { name: '독서왕 랭킹' })).toHaveLength(1);
    expect(screen.queryByText('독서왕 랭킹')).toBeNull();
    // 트로피 아이콘과 "랭킹"을 가로로 나란히 둔 chip 바탕의 알약 칩(높이 40dp, 좌우 spacing.md, 테두리 없음)이다.
    const style = StyleSheet.flatten(ranking.props.style);
    expect(style).toMatchObject({ flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingHorizontal: 12, backgroundColor: colors.surface.chip, borderRadius: radii.pill });
    expect(style.borderWidth).toBeUndefined();
    // 보이는 칩은 40dp이고 위아래 hitSlop을 더해 누르는 높이가 44dp다.
    expect(style.minHeight + ranking.props.hitSlop.top + ranking.props.hitSlop.bottom).toBeGreaterThanOrEqual(44);
    // 제목 줄 높이는 다른 화면과 같은 44dp다.
    expect(StyleSheet.flatten(screen.getByTestId('screen-header').props.style)).toMatchObject({ height: 44 });
    const [glyph, label] = within(ranking).getAllByText(/./);
    // 아이콘은 앱의 MaterialCommunityIcons 글꼴로 그린 camel 색 꾸밈이다.
    expect(glyph).toHaveProp('accessible', false);
    expect(StyleSheet.flatten(glyph.props.style)).toMatchObject({ fontFamily: 'material-community', color: colors.brand.camel });
    expect(label).toHaveTextContent('랭킹');
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({ color: colors.brand.espresso, fontSize: 16, fontFamily: 'NotoSansKR_500Medium' });
    expect(StyleSheet.flatten(glyph.props.style)).toMatchObject({ fontSize: Math.round(20 * Dimensions.get('window').fontScale) });
    await fireEvent.press(ranking);
    expect(await screen.findByText('독서왕 랭킹 화면')).toBeOnTheScreen();
    expect(screen).toHavePathname('/ranking');
});

test('FR-15 S-70 #124 큰 글씨 설정에서도 [랭킹] 버튼 글자가 잘리지 않고 아이콘도 함께 커져요', async () => {
    jest.mocked(feedList).mockResolvedValue([]);
    const window = Dimensions.get('window');
    const iconSize = (scale: number) => Math.round(20 * scale);
    try {
        await renderRouter(routes, { initialUrl: '/lounge' });
        const ranking = await screen.findByRole('button', { name: '독서왕 랭킹' });
        await act(async () => { Dimensions.set({ window: { ...window, fontScale: window.fontScale * 2 } }); });
        const [glyph, label] = within(screen.getByTestId('lounge-ranking')).getAllByText(/./);
        await waitFor(() => expect(StyleSheet.flatten(glyph.props.style)).toMatchObject({ fontSize: iconSize(window.fontScale * 2) }));
        // 한 줄로 자르거나 글씨 크기를 막지 않는다.
        expect(label.props.numberOfLines).toBeUndefined();
        expect(label.props.allowFontScaling).not.toBe(false);
        // 버튼은 줄지 않고 높이가 고정되지 않아(최소 높이만 있음) 글씨가 커지면 늘어난다. 좁으면 제목이 줄바꿈된다.
        const style = StyleSheet.flatten(screen.getByTestId('lounge-ranking').props.style);
        expect(style).toMatchObject({ flexShrink: 0, minHeight: 40 });
        expect(style.height).toBeUndefined();
        expect(StyleSheet.flatten(screen.getByRole('header', { name: '라운지' }).props.style)).toMatchObject({ flex: 1 });
        expect(ranking).toBeOnTheScreen();
    } finally {
        await act(async () => { Dimensions.set({ window }); });
    }
});

test('#156 S-70 제목 아래 설명은 작게 muted로 마침표 없이 두고, 검색창은 테두리 없는 sandSoft 알약(44dp 이상)이에요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge' });
    const intro = await screen.findByText('같은 책을 읽은 사람들의 감상을 찾아보세요');
    expect(StyleSheet.flatten(intro.props.style)).toMatchObject({ color: colors.text.muted, fontSize: 13 });
    const input = screen.getByLabelText('책 이름');
    expect(input).toHaveProp('placeholder', '책 이름으로 찾기');
    const style = StyleSheet.flatten(input.props.style);
    expect(style).toMatchObject({ backgroundColor: colors.surface.sandSoft, borderRadius: radii.pill, minHeight: 44 });
    expect(style.borderWidth).toBeUndefined();
    // 높이를 고정하지 않아 큰 글씨에서는 늘어난다.
    expect(style.height).toBeUndefined();
});

test('FR-16 FR-08 FR-09 S-70~72 #124 자동완성으로 책 고르기→책 묶음→상세→좋아요·취소가 이어져요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge' });
    expect(await screen.findByText('최근 공개 감상')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '독서왕 랭킹' })).not.toBeDisabled();
    expect(screen.queryByRole('button', { name: '책 감상 검색' })).toBeNull();
    await fireEvent(screen.getByLabelText('책 이름'), 'focus');
    await fireEvent.changeText(screen.getByLabelText('책 이름'), ' 데미안 ');
    await fireEvent.press(await screen.findByRole('button', { name: '데미안, 헤르만 헤세, 1명의 감상' }));
    expect(within(await screen.findByTestId('book-group-header')).getByText('헤르만 헤세')).toBeOnTheScreen();
    // 고른 책 묶음 하나만 보여 준다.
    expect(screen.queryByText('다른 저자')).toBeNull();
    expect(searchBookReviews).toHaveBeenCalledWith('데미안', expect.anything());
    await fireEvent.press(screen.getByRole('button', { name: '데미안 · 독자님의 감상 보기, 좋아요 2개' }));
    expect(await screen.findByText(item.body!)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^추천하기,/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^추천 취소,/ })).not.toBeDisabled());
    expect(screen.getByRole('button', { name: /추천 취소, 추천 3개$/ })).toBeOnTheScreen();
    expect(client.getQueryData(loungeKeys.feed)).toEqual([expect.objectContaining({ likedByMe: true, likeCount: 3 })]);
    expect(client.getQueryData<BookReviewSearchResponse>(loungeKeys.books('데미안'))?.[0].reviews[0].likedByMe).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: /^추천 취소,/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /^추천하기,/ })).not.toBeDisabled());
    expect(screen.getByRole('button', { name: /추천하기, 추천 2개$/ })).toBeOnTheScreen();
    expect(likeReview).toHaveBeenCalledTimes(1);
    expect(unlikeReview).toHaveBeenCalledTimes(1);
});

test('FR-09 S-72 낙관적 좋아요는 연속 탭에도 한 번 요청하고 실패하면 캐시를 되돌려요', async () => {
    let reject!: (error: Error) => void;
    jest.mocked(likeReview).mockImplementation(() => new Promise<ReviewLikeResponse>((_resolve, fail) => { reject = fail; }));
    client.setQueryData(loungeKeys.feed, [item]);
    client.setQueryData(loungeKeys.books('데미안'), groups);
    await renderRouter(routes, { initialUrl: '/lounge/review-1' });
    const button = await screen.findByRole('button', { name: /^추천하기,/ });
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(likeReview).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('button', { name: /추천 취소, 추천 3개$/, busy: true })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^추천 취소,/ })).toBeDisabled();
    await act(async () => reject(new ApiError('http', 'FAIL', '좋아요를 반영하지 못했어요.', 500)));
    await waitFor(() => expect(screen.getByRole('button', { name: /^추천하기,/ })).not.toBeDisabled());
    expect(client.getQueryData(loungeKeys.feed)).toEqual([item]);
    expect(client.getQueryData(loungeKeys.books('데미안'))).toEqual(groups);
    expect(screen.getByRole('button', { name: /추천하기, 추천 2개$/ })).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
});

test.each(['/lounge', demianUrl, '/lounge/review-1'])(
    'NFR-06 S-70~72 %s 오프라인이면 대기하지 않고 요청 없이 안내해요', async initialUrl => {
        onlineManager.setOnline(false);
        jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
        await renderRouter(routes, { initialUrl });
        expect(await screen.findByText(offlineMessage)).toBeOnTheScreen();
        expect(feedList).not.toHaveBeenCalled();
        expect(searchBookReviews).not.toHaveBeenCalled();
        expect(feedItem).not.toHaveBeenCalled();
    },
);

test('NFR-06 S-71 연결 조회가 멈춰도 1초 이내 안내하고 재시도할 수 있어요', async () => {
    jest.mocked(NetInfo.fetch).mockImplementation(() => new Promise(() => {}));
    await renderRouter(routes, { initialUrl: demianUrl });
    expect(await screen.findByText(offlineMessage, {}, { timeout: 900 })).toBeOnTheScreen();
    expect(searchBookReviews).not.toHaveBeenCalled();
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true } as NetInfoState);
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(within(await screen.findByTestId('book-group-header')).getByText('헤르만 헤세')).toBeOnTheScreen();
});

test('NFR-06 FR-09 S-72 상세를 읽던 중 오프라인이면 좋아요 요청 없이 안내해요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge/review-1' });
    const button = await screen.findByRole('button', { name: /^추천하기,/ });
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
    await fireEvent.press(button);
    expect(await screen.findByText(offlineMessage)).toBeOnTheScreen();
    expect(likeReview).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /추천하기, 추천 2개$/ })).toBeOnTheScreen();
});

test.each(['detail', 'like'])('#91 FR-08 S-72 %s 응답이 404면 감상과 좋아요를 숨기고 삭제됐거나 비공개로 바뀐 감상이라고 알려요', async mode => {
    const missing = new ApiError('http', 'NOT_FOUND', '감상이 없어요.', 404);
    if (mode === 'detail') jest.mocked(feedItem).mockRejectedValue(missing);
    else jest.mocked(likeReview).mockRejectedValue(missing);
    await renderRouter(routes, { initialUrl: '/lounge/review-1' });
    if (mode === 'like') await fireEvent.press(await screen.findByRole('button', { name: /^추천하기,/ }));
    expect(await screen.findByText('삭제됐거나 비공개로 바뀐 감상이에요.')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(item.body!)).toBeNull();
    expect(screen.queryByRole('button', { name: /^추천하기,/ })).toBeNull();
});

test('FR-16 S-71 #124 고른 책에 이제 공개 감상이 없으면 빈 상태를 안내해요', async () => {
    jest.mocked(searchBookReviews).mockResolvedValue([groups[1]]);
    await renderRouter(routes, { initialUrl: demianUrl });
    expect(await screen.findByText('아직 공개된 감상이 없어요')).toBeOnTheScreen();
    expect(screen.queryByText('다른 저자')).toBeNull();
});

test('FR-16 S-71 #124 고른 책 없이 열면 요청하지 않고 목록에서 책을 고르라고 안내해요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge/search?query=데미안' });
    expect(screen.getByText('목록에서 책을 골라 주세요')).toBeOnTheScreen();
    expect(searchBookReviews).not.toHaveBeenCalled();
});

test('FR-09 S-72 좋아요 취소가 실패하면 선택 상태와 개수를 되돌린 뒤 재시도해요', async () => {
    const liked = { ...item, likedByMe: true, likeCount: 3 };
    jest.mocked(feedItem).mockResolvedValue(liked);
    jest.mocked(unlikeReview).mockRejectedValueOnce(new ApiError('http', 'FAIL', '좋아요를 반영하지 못했어요.', 500));
    await renderRouter(routes, { initialUrl: '/lounge/review-1' });
    await fireEvent.press(await screen.findByRole('button', { name: /^추천 취소,/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('좋아요를 반영하지 못했어요.');
    expect(screen.getByRole('button', { name: /추천 취소, 추천 3개$/ })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: /^추천 취소,/ })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: /^추천 취소,/ }));
    expect(await screen.findByRole('button', { name: /추천하기, 추천 2개$/ })).toBeOnTheScreen();
    expect(unlikeReview).toHaveBeenCalledTimes(2);
});

test('FR-09 S-72 계정 전환으로 캐시를 비운 뒤 도착한 좋아요는 새 캐시를 바꾸지 않아요', async () => {
    let resolve!: (value: ReviewLikeResponse) => void;
    jest.mocked(likeReview).mockImplementation(() => new Promise<ReviewLikeResponse>(done => { resolve = done; }));
    await renderRouter(routes, { initialUrl: '/lounge/review-1' });
    await fireEvent.press(await screen.findByRole('button', { name: /^추천하기,/ }));
    await waitFor(() => expect(likeReview).toHaveBeenCalledTimes(1));
    await act(async () => {
        client.clear();
        client.setQueryData(loungeKeys.feed, [item]);
        client.setQueryData(loungeKeys.item(item.id), item);
        resolve({ likeCount: 3, likedByMe: true });
    });
    expect(client.getQueryData(loungeKeys.feed)).toEqual([item]);
    expect(client.getQueryData(loungeKeys.item(item.id))).toEqual(item);
});

test('FR-08 S-70 조회 오류는 재시도하면 최근 감상을 표시해요', async () => {
    jest.mocked(feedList).mockRejectedValueOnce(new ApiError('network', 'NETWORK_ERROR', '서버에 연결하지 못했어요.'));
    await renderRouter(routes, { initialUrl: '/lounge' });
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결하지 못했어요.');
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(await screen.findByRole('button', { name: '독자, 각자의 길을 찾는 이야기가 오래 남았어요., 『데미안』' })).toBeOnTheScreen();
});

test('FR-08 FR-09 S-70 S-72 좋아요 전에 취소한 최초 목록 조회는 다시 시작해요', async () => {
    jest.mocked(feedList).mockImplementationOnce(() => new Promise(() => {}))
        .mockResolvedValueOnce([{ ...item, likeCount: 3, likedByMe: true }]);
    function RecentFeedState() {
        const feed = useFeed();
        return <Text>{feed.data ? '최근 목록 조회 완료' : '최근 목록 조회 중'}</Text>;
    }
    await renderRouter({ ...routes,
        _layout: () => <QueryClientProvider client={client}><RecentFeedState /><Slot /></QueryClientProvider>,
    }, { initialUrl: '/lounge/review-1' });
    await fireEvent.press(await screen.findByRole('button', { name: /^추천하기,/ }));
    expect(await screen.findByText('최근 목록 조회 완료')).toBeOnTheScreen();
    expect(feedList).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(loungeKeys.feed)).toEqual([expect.objectContaining({ likeCount: 3, likedByMe: true })]);
});

describe('#91 라운지 새로고침', () => {
    const removed = { ...item, id: 'review-removed', nickname: '지운 독자' };
    const removedRow = { name: '지운 독자, 각자의 길을 찾는 이야기가 오래 남았어요., 『데미안』' };
    const tabRoutes = {
        '(tabs)/_layout': () => <QueryClientProvider client={client}><Tabs>
            <Tabs.Screen name="lounge" /><Tabs.Screen name="shelf" />
        </Tabs></QueryClientProvider>,
        '(tabs)/lounge': Lounge,
        '(tabs)/shelf': () => <Text>책장</Text>,
        'lounge/[id]': Detail,
    };

    test('S-70 라운지 탭으로 돌아올 때마다 최근 공개 감상을 다시 받아 지운 감상이 사라져요', async () => {
        jest.mocked(feedList).mockResolvedValueOnce([item, removed]).mockResolvedValue([item]);
        await renderRouter(tabRoutes, { initialUrl: '/lounge' });
        expect(await screen.findByRole('button', removedRow)).toBeOnTheScreen();
        // 처음 열 때 탭 포커스와 목록 조회가 겹쳐도 한 번만 요청한다.
        expect(feedList).toHaveBeenCalledTimes(1);
        await act(async () => router.navigate('/shelf'));
        await act(async () => router.navigate('/lounge'));
        await waitFor(() => expect(screen.queryByRole('button', removedRow)).toBeNull());
        expect(feedList).toHaveBeenCalledTimes(2);
        expect(screen.getByRole('button', { name: '독자, 각자의 길을 찾는 이야기가 오래 남았어요., 『데미안』' })).toBeOnTheScreen();
    });

    test('S-70 목록을 아래로 당기면 서버에서 다시 받아요', async () => {
        jest.mocked(feedList).mockResolvedValueOnce([item, removed]).mockResolvedValue([item]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        expect(await screen.findByRole('button', removedRow)).toBeOnTheScreen();
        // jest의 RefreshControl 대체 구현은 속성을 화면 트리에 넘기지 않아, 마지막으로 그린 컨트롤의 속성으로 당김을 흉내 낸다.
        const pull = () => (RefreshControl as unknown as { latestRef: { props: RefreshControlProps } }).latestRef.props;
        expect(pull()).toMatchObject({ refreshing: false, accessibilityLabel: '라운지 새로고침' });
        await act(async () => pull().onRefresh?.());
        await waitFor(() => expect(screen.queryByRole('button', removedRow)).toBeNull());
        expect(feedList).toHaveBeenCalledTimes(2);
        expect(pull().refreshing).toBe(false);
    });

    test('S-70 S-72 내 감상을 보낸 동기화가 끝나면 라운지 목록을 다시 받고, 구독을 끊으면 받지 않아요', async () => {
        let synced!: () => void;
        const unsubscribe = jest.fn();
        const disconnect = connectLoungeSyncRefresh(client, listener => { synced = listener; return unsubscribe; });
        jest.mocked(feedList).mockResolvedValueOnce([item, removed]).mockResolvedValue([item]);
        await renderRouter(routes, { initialUrl: '/lounge' });
        expect(await screen.findByRole('button', removedRow)).toBeOnTheScreen();
        await act(async () => synced());
        await waitFor(() => expect(screen.queryByRole('button', removedRow)).toBeNull());
        expect(feedList).toHaveBeenCalledTimes(2);
        disconnect();
        expect(unsubscribe).toHaveBeenCalledTimes(1);
    });

    test('S-72 상세가 404면 목록·검색 캐시를 무효로 해 지운 감상이 남지 않게 해요', async () => {
        jest.mocked(feedItem).mockRejectedValue(new ApiError('http', 'NOT_FOUND', '감상이 없어요.', 404));
        client.setQueryData(loungeKeys.feed, [item, removed]);
        client.setQueryData(loungeKeys.books('데미안'), groups);
        await renderRouter(routes, { initialUrl: '/lounge/review-removed' });
        expect(await screen.findByText('삭제됐거나 비공개로 바뀐 감상이에요.')).toBeOnTheScreen();
        await waitFor(() => expect(client.getQueryState(loungeKeys.feed)?.isInvalidated).toBe(true));
        expect(client.getQueryState(loungeKeys.books('데미안'))?.isInvalidated).toBe(true);
    });
});

test('#91 S-70 다시 받는 중에 아래로 당겨도 진행 중인 요청을 취소하지 않고 그 결과를 기다려요', async () => {
    let resolve!: (value: FeedItem[]) => void;
    const removed = { ...item, id: 'review-removed', nickname: '지운 독자' };
    jest.mocked(feedList).mockResolvedValueOnce([item, removed])
        .mockImplementationOnce(() => new Promise<FeedItem[]>(done => { resolve = done; }));
    await renderRouter(routes, { initialUrl: '/lounge' });
    expect(await screen.findByRole('button', { name: '지운 독자, 각자의 길을 찾는 이야기가 오래 남았어요., 『데미안』' })).toBeOnTheScreen();
    // 목록이 있는 상태에서 다시 받는 중(탭 복귀·동기화 후 등)에 당긴다. TanStack Query는 데이터가 있을 때만 진행 중인 요청을 취소한다.
    await act(async () => { void client.refetchQueries({ queryKey: loungeKeys.feed }); });
    await waitFor(() => expect(feedList).toHaveBeenCalledTimes(2));
    const pull = () => (RefreshControl as unknown as { latestRef: { props: RefreshControlProps } }).latestRef.props;
    await act(async () => { pull().onRefresh?.(); });
    expect(pull().refreshing).toBe(true);
    expect(feedList).toHaveBeenCalledTimes(2);
    await act(async () => resolve([item]));
    await waitFor(() => expect(screen.queryByRole('button', { name: '지운 독자, 각자의 길을 찾는 이야기가 오래 남았어요., 『데미안』' })).toBeNull());
    await waitFor(() => expect(pull().refreshing).toBe(false));
    expect(feedList).toHaveBeenCalledTimes(2);
});

describe('#148 S-72 감상 상세·추천 하트', () => {
    const hidden = { includeHiddenElements: true };
    const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten((typeof node.props.style === 'function'
        ? (node.props.style as (state: { pressed: boolean }) => unknown)({ pressed: false }) : node.props.style) as never) as Record<string, unknown>;

    test('추천 버튼은 테두리·바탕 없이 하트와 작은 개수만 보이고, 누르면 빈 하트(muted)가 채운 하트(error)로 바뀌어요', async () => {
        await renderRouter(routes, { initialUrl: '/lounge/review-1' });
        const button = await screen.findByRole('button', { name: '추천하기, 추천 2개' });
        expect(button).not.toBeSelected();
        const style = flat(button);
        expect(style.backgroundColor).toBeUndefined();
        expect(style.borderWidth).toBeUndefined();
        // 보이는 하트는 작고 누르는 영역은 hitSlop으로 가로·세로 44dp 이상이다.
        const icon = within(button).getByTestId('like-icon', hidden);
        const iconSize = flat(icon).fontSize as number;
        expect(iconSize + button.props.hitSlop * 2).toBeGreaterThanOrEqual(44);
        expect(flat(icon).color).toBe(colors.text.muted);
        const outlineGlyph = String(icon.props.children);
        expect(within(button).getByTestId('like-count')).toHaveTextContent('2');
        expect(flat(within(button).getByTestId('like-count')).color).toBe(colors.text.muted);
        await fireEvent.press(button);
        const liked = await screen.findByRole('button', { name: '추천 취소, 추천 3개' });
        await waitFor(() => expect(liked).not.toBeDisabled());
        expect(liked).toBeSelected();
        expect(flat(within(liked).getByTestId('like-icon', hidden)).color).toBe(colors.state.error);
        // 채운 하트와 빈 하트는 글리프(모양)도 다르다.
        expect(String(within(liked).getByTestId('like-icon', hidden).props.children)).not.toBe(outlineGlyph);
    });

    test('다른 사람 독후감은 제목 줄 "독후감", 책 정보 줄(작성자 닉네임), 쓴 때(상대 시간), 노트 종이 본문, 한줄평 인용 카드 순서이고 수정·삭제가 없어요', async () => {
        // #148 감상을 받은 시각이 쓴 지 3시간 뒤면 "3시간 전"이다.
        jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-24T18:30:00Z'));
        jest.mocked(feedItem).mockResolvedValue({ ...item, coverUrl: null, bodyWrittenAt: '2026-11-24T15:30:00Z' });
        await renderRouter(routes, { initialUrl: '/lounge/review-1' });
        // 감상 모음을 받아 둔 적이 없으면 번호 없이 "독후감"이다.
        expect(await screen.findByRole('header', { name: '독후감' })).toBeOnTheScreen();
        expect(within(screen.getByTestId('screen-header')).getByRole('button', { name: '추천하기, 추천 2개' })).toBeOnTheScreen();
        expect(within(screen.getByTestId('review-detail-book')).getByText('데미안')).toBeOnTheScreen();
        expect(screen.getByTestId('review-book-byline')).toHaveTextContent('독자');
        expect(screen.getByLabelText('3시간 전')).toHaveTextContent('3시간 전');
        expect(screen.queryByText('2026. 11. 25.')).toBeNull();
        expect(within(screen.getByTestId('note-paper')).getByText(item.body!)).toBeOnTheScreen();
        expect(within(screen.getByTestId('review-detail-one-line')).getByText(item.oneLine!)).toBeOnTheScreen();
        expect(screen.queryByRole('button', { name: /수정|삭제/ })).toBeNull();
        expect(screen.queryByTestId('mine-chip')).toBeNull();
    });

    test('내 독후감이면 작성자 닉네임 오른쪽에 "(내 감상)" 글자 대신 "내 감상" 칩을 붙여요', async () => {
        jest.mocked(feedItem).mockResolvedValue({ ...item, mine: true });
        await renderRouter(routes, { initialUrl: '/lounge/review-1' });
        expect(await screen.findByTestId('review-book-byline')).toHaveTextContent(/^독자$/);
        expect(screen.getByTestId('mine-chip')).toHaveTextContent('내 감상');
        expect(screen.queryByText(/\(내 감상\)/)).toBeNull();
    });

    test('S-76에서 받아 둔 감상 모음이 있으면 제목 줄에 그 사람이 그 책에 쓴 순서 번호를 붙이고, 새로 요청하지 않아요', async () => {
        const first = { ...item, id: 'review-0', userBookId: 'ub-1', body: '처음 쓴 독후감', bodyWrittenAt: '2026-10-01T00:00:00Z' };
        const second = { ...item, userBookId: 'ub-1', bodyWrittenAt: '2026-11-24T15:30:00Z' };
        client.setQueryData(loungeKeys.userBook('ub-1'), [second, first]);
        jest.mocked(feedItem).mockResolvedValue(second);
        await renderRouter(routes, { initialUrl: '/lounge/review-1' });
        expect(await screen.findByRole('header', { name: '독후감 2' })).toBeOnTheScreen();
        expect(feedUserBook).not.toHaveBeenCalled();
    });

    test('독후감 없이 한줄평만 있으면 제목 줄이 "한줄평"이고 인용 카드만 보여요', async () => {
        jest.mocked(feedItem).mockResolvedValue({ ...item, body: null });
        await renderRouter(routes, { initialUrl: '/lounge/review-1' });
        expect(await screen.findByRole('header', { name: '한줄평' })).toBeOnTheScreen();
        expect(screen.getByText(item.oneLine!)).toBeOnTheScreen();
        expect(screen.queryByTestId('note-paper')).toBeNull();
    });
});
