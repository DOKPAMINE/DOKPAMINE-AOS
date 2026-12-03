import { Alert, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import Storage from 'expo-sqlite/kv-store';
import TabLayout from '../../../app/(tabs)/_layout';
import HomeScreen from '../../../app/(tabs)/index';
import BookDetailRoute from '../../../app/book/[id]/index';
import { tokenStorage } from '../../api/tokenStorage';
import { initializeDatabase, prepareRecordDatabase } from '../../db/client';
import { memorySQLite } from '../../db/__tests__/sqliteAdapter';
import type { SaveInput } from '../../db/repository';
import type { BookRecord } from '../../db/schema';
import { pauseTimer, startTimer } from '../../domain/timerState';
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
jest.mock('../../db/client', () => ({ ...jest.requireActual('../../db/client'), initializeDatabase: jest.fn() }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn() }));

const demianId = '00000000-0000-4000-8000-000000000001';
const otherId = '00000000-0000-4000-8000-000000000003';
const sessionId = '00000000-0000-4000-8000-000000000002';
const t0 = Date.parse('2026-11-02T01:00:00Z');
const book = (id: string, title: string): SaveInput<BookRecord> => ({ id, title, author: '헤르만 헤세', isbn: null, publisher: null, totalPages: 240, currentPage: 84,
    genre: '소설/시', status: 'READING', coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0, completedAt: null });
let memory: ReturnType<typeof memorySQLite>;

function ReadingStub() {
    const { bookId } = useLocalSearchParams<{ bookId?: string }>();
    return <Text>{`타이머 화면 ${bookId ?? ''}`}</Text>;
}
const Tab = (name: string) => function TabStub() { return <Text accessibilityRole="header">{name}</Text>; };
const routes = {
    '(tabs)/_layout': TabLayout, '(tabs)/index': HomeScreen, '(tabs)/shelf': Tab('책장'), '(tabs)/calendar': Tab('캘린더'),
    '(tabs)/lounge': Tab('라운지'), '(tabs)/my': Tab('마이'), 'reading-start': ReadingStub, 'book/[id]/index': BookDetailRoute,
};
const store = () => readingStorage('reader');
const saveRunning = () => store().save({ timer: startTimer(sessionId, demianId, 84, t0), confirmedChecks: 0 });
const savePaused = () => store().save({ timer: pauseTimer(startTimer(sessionId, demianId, 84, t0), t0 + 60_000), confirmedChecks: 0 });
const open = async (url: string) => { await renderRouter(routes, { initialUrl: url }); await act(async () => { jest.advanceTimersByTime(0); }); };

beforeEach(async () => {
    Storage.clearSync();
    memory = memorySQLite();
    const prepared = await prepareRecordDatabase(memory.sqlite);
    prepared.repository.books.save(book(demianId, '데미안'));
    prepared.repository.books.save(book(otherId, '수레바퀴 아래서'));
    jest.mocked(initializeDatabase).mockResolvedValue(prepared);
    jest.mocked(tokenStorage.getSession).mockResolvedValue({ userId: 'reader', accessToken: 'token', expiresAt: '2099-01-01' });
    jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.useFakeTimers();
    jest.setSystemTime(t0 + 65_000);
});
afterEach(() => { memory.connection.close(); jest.restoreAllMocks(); jest.clearAllMocks(); jest.useRealTimers(); });

describe('미니 타이머 바', () => {
    test('FR-02 S-30 S-41 책장 탭에서 읽는 중인 책과 경과 시간을 보여 주고 1초마다 갱신해요', async () => {
        saveRunning();
        await open('/shelf');
        expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
        expect(screen.getByText('데미안')).toBeOnTheScreen();
        expect(screen.getByText('읽는 중')).toBeOnTheScreen();
        expect(screen.getByText('00:01:05')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '쉬기' })).toBeOnTheScreen();
        await act(async () => { jest.advanceTimersByTime(1000); });
        expect(screen.getByText('00:01:06')).toBeOnTheScreen();
    });

    test('FR-02 S-42 S-60 쉬는 중이면 시간이 멈추고 다시 읽기 버튼을 보여요', async () => {
        savePaused();
        await open('/calendar');
        expect(await screen.findByText('쉬는 중')).toBeOnTheScreen();
        expect(screen.getByText('00:01:00')).toBeOnTheScreen();
        await act(async () => { jest.advanceTimersByTime(5000); });
        expect(screen.getByText('00:01:00')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '다시 읽기' })).toBeOnTheScreen();
    });

    test('FR-02 S-70 진행 중 타이머가 없으면 미니 바를 그리지 않아요', async () => {
        await open('/lounge');
        expect(await screen.findByRole('header', { name: '라운지' })).toBeOnTheScreen();
        expect(screen.queryByTestId('timer-mini-bar')).toBeNull();
    });

    test('FR-02 S-10 S-41 홈과 타이머 화면에서는 미니 바를 숨겨요', async () => {
        saveRunning();
        await open('/');
        expect(await screen.findByTestId('active-timer-card')).toBeOnTheScreen();
        expect(screen.queryByTestId('timer-mini-bar')).toBeNull();
        await act(() => router.push(`/reading-start?bookId=${demianId}`));
        expect(await screen.findByText(`타이머 화면 ${demianId}`)).toBeOnTheScreen();
        expect(screen.queryByTestId('timer-mini-bar')).toBeNull();
    });

    test('FR-02 S-80 S-41 미니 바를 누르면 진행 중인 책의 타이머 화면으로 가요', async () => {
        saveRunning();
        await open('/my');
        await fireEvent.press(await screen.findByRole('button', { name: '데미안, 읽는 중, 00:01:05' }));
        expect(await screen.findByText(`타이머 화면 ${demianId}`)).toBeOnTheScreen();
        expect(screen).toHavePathname('/reading-start');
    });

    // #175 미니 바는 감싸는 칸(배경·여백 포함)에 testID가 있어, 이것이 없으면 탭 바 위에 바 높이만큼의 자리도 없다.
    // Jest에서는 실제 높이를 잴 수 없으므로 감싸는 칸이 그려지지 않는지로 확인한다.
    const miniBar = () => screen.queryByTestId('timer-mini-bar', { includeHiddenElements: true });
    // 실제 사용처럼 홈에서 시작해 탭을 옮긴다.
    const openTab = async (url: string) => { await open('/'); await act(() => router.navigate(url)); };
    // 타이머 화면에서 마치면(저장·취소 모두) 진행 중 타이머를 기기 KV에서 지우고 돌아온 뒤, 다시 그 탭으로 간다.
    const endTimerAndReturn = async (url: string, tab: string) => {
        await act(() => router.push(`/reading-start?bookId=${demianId}`));
        expect(await screen.findByText(`타이머 화면 ${demianId}`)).toBeOnTheScreen();
        await act(async () => { store().clear(); });
        await act(() => router.back());
        await act(() => router.navigate(url));
        expect(await screen.findByRole('header', { name: tab })).toBeOnTheScreen();
    };

    test.each([['S-30', '/shelf', '책장'], ['S-60', '/calendar', '캘린더']])(
        'FR-02 %s 타이머를 마치고 탭으로 돌아오면 미니 바와 그 자리가 모두 사라져요', async (_id, url, tab) => {
            saveRunning();
            await openTab(url);
            expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
            await endTimerAndReturn(url, tab);
            await waitFor(() => expect(miniBar()).toBeNull());
        });

    test('FR-02 S-30 S-60 책장에서 시작한 타이머를 마친 뒤 캘린더로 가도 미니 바 자리가 없어요', async () => {
        saveRunning();
        await openTab('/shelf');
        expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
        await endTimerAndReturn('/calendar', '캘린더');
        await waitFor(() => expect(miniBar()).toBeNull());
        await act(() => router.navigate('/shelf'));
        expect(await screen.findByRole('header', { name: '책장' })).toBeOnTheScreen();
        expect(miniBar()).toBeNull();
    });

    test.each([['S-30', '/shelf', '책장'], ['S-60', '/calendar', '캘린더']])(
        'FR-02 %s 타이머를 마친 뒤 다시 독서를 시작하면 미니 바가 다시 생겨요', async (_id, url, tab) => {
            saveRunning();
            await openTab(url);
            expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
            await endTimerAndReturn(url, tab);
            await waitFor(() => expect(miniBar()).toBeNull());
            await act(async () => { saveRunning(); });
            expect(await screen.findByTestId('timer-mini-bar')).toBeOnTheScreen();
            expect(screen.getByRole('button', { name: '쉬기' })).toBeOnTheScreen();
        });

    test('FR-02 S-42 미니 바의 쉬기를 누르면 시각 기반으로 일시정지하고 저장해요', async () => {
        saveRunning();
        await open('/shelf');
        await fireEvent.press(await screen.findByRole('button', { name: '쉬기' }));
        expect(await screen.findByText('쉬는 중')).toBeOnTheScreen();
        expect(store().peek()?.timer).toMatchObject({ sessionId, runningSinceMs: null, accumulatedMs: 65_000 });
        await fireEvent.press(screen.getByRole('button', { name: '다시 읽기' }));
        expect(await screen.findByText('읽는 중')).toBeOnTheScreen();
        expect(store().peek()?.timer.runningSinceMs).toBe(t0 + 65_000);
    });
});

describe('홈 진행 중 타이머 카드', () => {
    test('FR-02 S-10 타이머 진행 중이면 책 카드·독서 시작하기 대신 진행 중 타이머 카드를 보여요', async () => {
        saveRunning();
        await open('/');
        const card = await screen.findByTestId('active-timer-card');
        expect(card).toHaveTextContent(/데미안/);
        expect(screen.getByRole('header', { name: '지금 읽는 중' })).toBeOnTheScreen();
        expect(screen.getByText('오늘 읽은 시간')).toBeOnTheScreen();
        expect(screen.getByRole('progressbar', { name: '독서 진행' })).toHaveAccessibilityValue({ text: '84 / 240쪽' });
        expect(screen.getByLabelText('독서 시간 00:01:05')).toBeOnTheScreen();
        expect(screen.getByLabelText('상태 읽는 중')).toBeOnTheScreen();
        expect(screen.getAllByRole('button', { name: '이어서 읽기' })).toHaveLength(1);
        expect(screen.queryByRole('button', { name: /독서 시작하기/ })).toBeNull();
        // #161·#166 읽는 동안에는 책 등록 칸도 숨겨 타이머 카드와 이어서 읽기에 집중한다.
        expect(screen.queryByRole('button', { name: '책 등록하기' })).toBeNull();
        expect(screen.queryByRole('header', { name: '최근에 읽은 책' })).toBeNull();
        await fireEvent.press(screen.getByRole('button', { name: '쉬기' }));
        expect(await screen.findByLabelText('상태 쉬는 중')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '다시 읽기' })).toBeOnTheScreen();
        await fireEvent.press(screen.getByRole('button', { name: '이어서 읽기' }));
        expect(await screen.findByText(`타이머 화면 ${demianId}`)).toBeOnTheScreen();
    });

    test('FR-02 S-10 타이머가 끝나면 원래 홈 모양으로 돌아가요', async () => {
        saveRunning();
        await open('/');
        expect(await screen.findByTestId('active-timer-card')).toBeOnTheScreen();
        await act(async () => { store().clear(); });
        await waitFor(() => expect(screen.queryByTestId('active-timer-card')).toBeNull());
        expect(screen.getByRole('header', { name: '읽는 중인 책' })).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: /독서 시작하기/ })).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '책 등록하기' })).toBeOnTheScreen();
    });
});

describe('다른 책 독서 시작', () => {
    const pressContinue = async () => {
        await fireEvent.press(await screen.findByRole('button', { name: '이어서 읽기' }));
        await act(async () => { jest.advanceTimersByTime(0); });
    };

    test('FR-02 S-31 S-40 다른 책 타이머가 진행 중이면 한 번에 한 권만 잴 수 있다고 알리고 읽던 책으로 보내요', async () => {
        saveRunning();
        await open(`/book/${otherId}`);
        await pressContinue();
        await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('『데미안』을 읽고 있어요',
            '한 번에 한 권만 잴 수 있어요. 지금 책을 마친 뒤 새 책을 시작해 주세요.', expect.any(Array), expect.any(Object)));
        const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)![2]!;
        expect(buttons.map(button => button.text)).toEqual(['취소', '읽던 책으로 가기']);
        expect(screen).toHavePathname(`/book/${otherId}`);
        await act(() => buttons.find(button => button.text === '읽던 책으로 가기')!.onPress!());
        expect(await screen.findByText(`타이머 화면 ${demianId}`)).toBeOnTheScreen();
    });

    test('FR-02 S-31 S-40 같은 책이면 알림 없이 바로 타이머 화면으로 가요', async () => {
        saveRunning();
        await open(`/book/${demianId}`);
        await pressContinue();
        expect(await screen.findByText(`타이머 화면 ${demianId}`)).toBeOnTheScreen();
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    test('FR-02 S-31 S-40 진행 중 타이머가 없으면 알림 없이 고른 책 타이머 화면으로 가요', async () => {
        await open(`/book/${otherId}`);
        await pressContinue();
        expect(await screen.findByText(`타이머 화면 ${otherId}`)).toBeOnTheScreen();
        expect(Alert.alert).not.toHaveBeenCalled();
    });
});
