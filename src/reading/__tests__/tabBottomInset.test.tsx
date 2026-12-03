import { StyleSheet, Text } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import Storage from 'expo-sqlite/kv-store';
import TabLayout from '../../../app/(tabs)/_layout';
import ShelfScreen from '../../../app/(tabs)/shelf';
import LoungeScreen from '../../../app/(tabs)/lounge';
import { feedList } from '../../api/endpoints';
import { tokenStorage } from '../../api/tokenStorage';
import { initializeDatabase, prepareRecordDatabase } from '../../db/client';
import { memorySQLite } from '../../db/__tests__/sqliteAdapter';
import type { SaveInput } from '../../db/repository';
import type { BookRecord } from '../../db/schema';
import { startTimer } from '../../domain/timerState';
import { readingStorage } from '../storage';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => {
    const values = new Map<string, string>();
    return { __esModule: true, default: {
        getItemSync: jest.fn((key: string) => values.get(key) ?? null),
        setItemSync: jest.fn((key: string, value: string) => { values.set(key, value); }),
        removeItemSync: jest.fn((key: string) => values.delete(key)),
        clearSync: () => values.clear(),
    } };
});
jest.mock('../../api/tokenStorage', () => ({ tokenStorage: { getSession: jest.fn() } }));
jest.mock('../../api/endpoints', () => ({ feedItem: jest.fn(), feedList: jest.fn(), feedUserBook: jest.fn(), likeReview: jest.fn(), searchBookReviews: jest.fn(), unlikeReview: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: jest.fn(), addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('../../db/client', () => ({ ...jest.requireActual('../../db/client'), initializeDatabase: jest.fn() }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn() }));

const bookId = '00000000-0000-4000-8000-000000000001';
const sessionId = '00000000-0000-4000-8000-000000000002';
const t0 = Date.parse('2026-11-02T01:00:00Z');
const book: SaveInput<BookRecord> = { id: bookId, title: '데미안', author: '헤르만 헤세', isbn: null, publisher: null, totalPages: 240, currentPage: 84,
    genre: '소설/시', status: 'READING', coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0, completedAt: null };
const BAR_HEIGHT = 64;
let memory: ReturnType<typeof memorySQLite>;
let client: QueryClient;

function ReadingStub() {
    const { bookId: id } = useLocalSearchParams<{ bookId?: string }>();
    return <Text>{`타이머 화면 ${id ?? ''}`}</Text>;
}
const Tab = (name: string) => function TabStub() { return <Text accessibilityRole="header">{name}</Text>; };
const routes = {
    _layout: () => <QueryClientProvider client={client}><Stack screenOptions={{ headerShown: false }} /></QueryClientProvider>,
    '(tabs)/_layout': TabLayout, '(tabs)/index': Tab('홈'), '(tabs)/shelf': ShelfScreen, '(tabs)/calendar': Tab('캘린더'),
    '(tabs)/lounge': LoungeScreen, '(tabs)/my': Tab('마이'), 'reading-start': ReadingStub,
};
const store = () => readingStorage('reader');
// Jest는 실제 배치를 하지 않으므로, 미니 바와 책장 자리가 잰 높이는 onLayout을 직접 불러 알린다.
const layoutMiniBar = async () => act(async () => screen.getByTestId('timer-mini-bar').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 393, height: BAR_HEIGHT } } }));
const layoutShelf = async (height: number) => act(async () => screen.getByTestId('shelf-area').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 345, height } } }));
const bottomInset = () => StyleSheet.flatten(screen.getByTestId('screen-root').props.style).paddingBottom;
const caseHeight = () => StyleSheet.flatten(screen.getByTestId('shelf-case-frame-0').props.style).height as number;
// 실제 사용처럼 홈에서 탭으로 가서, 타이머 화면을 열어 마치고(기기 KV에서 지움) 돌아온다.
const openTab = async (url: string) => {
    await renderRouter(routes, { initialUrl: '/' });
    await act(async () => { jest.advanceTimersByTime(0); });
    await act(() => router.navigate(url));
};
const endTimerAndReturn = async () => {
    await act(() => router.push(`/reading-start?bookId=${bookId}`));
    expect(await screen.findByText(`타이머 화면 ${bookId}`)).toBeOnTheScreen();
    await act(async () => { store().clear(); });
    await act(() => router.back());
};

beforeEach(async () => {
    Storage.clearSync();
    memory = memorySQLite();
    const prepared = await prepareRecordDatabase(memory.sqlite);
    prepared.repository.books.save(book);
    jest.mocked(initializeDatabase).mockResolvedValue(prepared);
    jest.mocked(tokenStorage.getSession).mockResolvedValue({ userId: 'reader', accessToken: 'token', expiresAt: '2099-01-01' });
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true, isInternetReachable: true } as NetInfoState);
    jest.mocked(feedList).mockResolvedValue([]);
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    store().save({ timer: startTimer(sessionId, bookId, 84, t0), confirmedChecks: 0 });
    jest.useFakeTimers();
    jest.setSystemTime(t0 + 65_000);
});
afterEach(() => { client.clear(); memory.connection.close(); jest.clearAllMocks(); jest.useRealTimers(); });

describe('#177 미니 바가 사라진 뒤 탭 하단', () => {
    test('FR-02 S-30 타이머를 마쳐 미니 바가 사라지면 책장 하단 여백이 없어지고 책장 크기를 다시 계산해 커져요', async () => {
        await openTab('/shelf');
        expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
        await layoutMiniBar();
        expect(bottomInset()).toBe(BAR_HEIGHT);
        // 미니 바 높이만큼 줄어든 자리에서 책장 크기를 정해요.
        await layoutShelf(512 - BAR_HEIGHT);
        const withBar = caseHeight();

        await endTimerAndReturn();
        await waitFor(() => expect(screen.queryByTestId('timer-mini-bar', { includeHiddenElements: true })).toBeNull());
        expect(bottomInset()).toBe(0);
        // 여백이 없어져 늘어난 자리로 다시 재면 책장도 그만큼 다시 커져요.
        await layoutShelf(512);
        expect(caseHeight()).toBeGreaterThan(withBar);
    });

    test('FR-02 S-70 타이머를 마쳐 미니 바가 사라지면 라운지 하단 여백도 없어져요', async () => {
        await openTab('/lounge');
        expect(await screen.findByRole('header', { name: '라운지' })).toBeOnTheScreen();
        expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
        await layoutMiniBar();
        expect(bottomInset()).toBe(BAR_HEIGHT);

        await endTimerAndReturn();
        await waitFor(() => expect(screen.queryByTestId('timer-mini-bar', { includeHiddenElements: true })).toBeNull());
        expect(bottomInset()).toBe(0);
    });

    test('FR-02 S-10 S-70 미니 바가 없는 홈으로 가면 여백이 0이고, 라운지로 돌아와 바가 다시 생기면 그 높이만큼 비워요', async () => {
        await openTab('/lounge');
        expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
        await layoutMiniBar();
        await act(() => router.navigate('/'));
        await waitFor(() => expect(screen.queryByTestId('timer-mini-bar', { includeHiddenElements: true })).toBeNull());
        expect(StyleSheet.flatten(screen.getByTestId('screen-root', { includeHiddenElements: true }).props.style).paddingBottom).toBe(0);
        await act(() => router.navigate('/lounge'));
        expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
        await layoutMiniBar();
        expect(bottomInset()).toBe(BAR_HEIGHT);
    });
});
