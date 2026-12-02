import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { AppState, Text, type AppStateStatus } from 'react-native';

import HomeScreen from '../app/(tabs)/index';
import Storage from 'expo-sqlite/kv-store';
import { tokenStorage } from '../src/api/tokenStorage';
import { initializeDatabase } from '../src/db/client';
import type { BookRecord, SessionRecord } from '../src/db/schema';
import { kstDate } from '../src/domain/kstDate';
import { readingStreak } from '../src/domain/readingSummary';

jest.mock('../src/db/client', () => ({ initializeDatabase: jest.fn() }));
// #161 홈에 아이콘(불꽃·시계·체크 등)이 생겨서, 다른 화면 테스트처럼 아이콘 글꼴을 불러오지 않게 한다.
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn(), useFonts: () => [true, null] }));
jest.mock('../src/api/tokenStorage', () => ({ tokenStorage: { getSession: jest.fn() } }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: jest.fn(), setItemSync: jest.fn() } }));

const now = new Date('2026-11-02T12:00:00+09:00').getTime();
const book = (id: string, title: string, status: BookRecord['status'] = 'READING'): BookRecord => ({
    id, title, status, author: '지은이', totalPages: 240, currentPage: 84, genre: '소설/시',
    isbn: null, publisher: null, coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0, completedAt: null,
    createdAt: now, updatedAt: now, deleted: false, syncPending: true, localVersion: 1,
});
const first = book('11111111-1111-4111-8111-111111111111', '첫 번째 책');
const second = book('22222222-2222-4222-8222-222222222222', '두 번째 책');
function session(id: string, date: string, activeSeconds: number, extra: Partial<SessionRecord> = {}): SessionRecord {
    const startedAt = Date.parse(date);
    return { id, bookId: first.id, startedAt, endedAt: startedAt + activeSeconds * 1000,
        activeSeconds, startPage: 0, endPage: null, source: 'TIMER', createdAt: startedAt,
        syncPending: true, localVersion: 1, deleted: false, ...extra };
}

const repository = {
    books: { list: jest.fn<BookRecord[], []>() },
    sessions: { list: jest.fn<SessionRecord[], []>() },
    subscribe: jest.fn<() => void, [() => void]>(),
};
let changed: () => void;
const unsubscribe = jest.fn();
function prepared() { return { repository } as unknown as Awaited<ReturnType<typeof initializeDatabase>>; }

function Destination() {
    const params = useLocalSearchParams();
    return <Text accessibilityRole="header">{JSON.stringify(params)}</Text>;
}
const routes = { index: HomeScreen, 'book-add': Destination, 'reading-start': Destination };

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(now);
    repository.books.list.mockReturnValue([]);
    repository.sessions.list.mockReturnValue([]);
    repository.subscribe.mockImplementation(listener => { changed = listener; return unsubscribe; });
    jest.mocked(initializeDatabase).mockResolvedValue(prepared());
    jest.mocked(tokenStorage.getSession).mockResolvedValue(null);
    jest.mocked(Storage.getItemSync).mockReturnValue(null);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

test('FR-04 S-10 로딩 후 책이 없으면 빈 안내와 등록 진입을 보여 줘요', async () => {
    let finish!: (value: Awaited<ReturnType<typeof initializeDatabase>>) => void;
    jest.mocked(initializeDatabase).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('독서 기록을 불러오고 있어요.')).toBeOnTheScreen();
    expect(screen.queryByText('0일')).toBeNull();
    await act(async () => finish(prepared()));
    expect(screen.getByText('아직 등록한 책이 없어요. 첫 책을 등록해 주세요.')).toBeOnTheScreen();
    expect(screen.getByText('0일')).toBeOnTheScreen();
    expect(screen.getByText('0초')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '책 등록하기' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '읽고 싶은 책 등록하기' })).toBeNull();
    // #166 읽는 중인 책이 없으면 독서 시작 버튼 없이 책 등록 줄만 둔다.
    expect(screen.queryByRole('button', { name: /독서 시작하기$/ })).toBeNull();
    expect(screen.queryByRole('header', { name: '오늘의 명언' })).toBeNull();
}, 30_000);

test.each([['책 등록하기', '/book-add', {}]])(
    'FR-04 S-10 %s에서 등록 경로와 상태를 전달해요', async (label, pathname, params) => {
        await renderRouter(routes, { initialUrl: '/' });
        await fireEvent.press(screen.getByRole('button', { name: label }));
        expect(screen).toHavePathname(pathname);
        expect(screen.getByRole('header')).toHaveTextContent(JSON.stringify(params));
    },
);

test('FR-04 S-10 포커스로 복귀해도 초기화 대기 중 기존 기록을 유지해요', async () => {
    repository.books.list.mockReturnValue([first]);
    await renderRouter({ ...routes, _layout: () => <Stack screenOptions={{ headerShown: false }} /> }, { initialUrl: '/' });
    await screen.findByRole('radio', { name: '첫 번째 책, 지은이' });
    await fireEvent.press(screen.getByRole('button', { name: '책 등록하기' }));
    let finish!: (value: Awaited<ReturnType<typeof initializeDatabase>>) => void;
    jest.mocked(initializeDatabase).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    await act(async () => router.back());
    expect(screen.getByRole('radio', { name: '첫 번째 책, 지은이' })).toBeOnTheScreen();
    expect(screen.queryByText('독서 기록을 불러오고 있어요.')).toBeNull();
    await act(async () => finish(prepared()));
    expect(screen.getByRole('radio', { name: '첫 번째 책, 지은이' })).toBeOnTheScreen();
});

test('FR-02 FR-04 S-10 읽는 중 책만 선택하고 같은 UUID로 독서 시작에 진입해요', async () => {
    repository.books.list.mockReturnValue([first, second, book('want', '읽고 싶은 책', 'WANT'), book('done', '완독한 책', 'DONE')]);
    await renderRouter(routes, { initialUrl: '/' });
    // #166 읽는 중 책 2권은 한 쪽에 모두 보이고 쪽 넘김은 없다.
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel)).toEqual(['첫 번째 책, 지은이', '두 번째 책, 지은이']);
    expect(screen.queryByRole('button', { name: '다음 페이지' })).toBeNull();
    expect(screen.getAllByRole('progressbar')[0]).toHaveAccessibilityValue({ text: '35%, 84 / 240쪽' });
    expect(screen.getByRole('radio', { name: '첫 번째 책, 지은이' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: '두 번째 책, 지은이' }));
    expect(screen.getByRole('radio', { name: '두 번째 책, 지은이' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '첫 번째 책, 지은이' })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: '두 번째 책 독서 시작하기' }));
    expect(screen).toHavePathname('/reading-start');
    expect(screen.getByRole('header')).toHaveTextContent(JSON.stringify({ bookId: second.id }));
});

test('FR-04 FR-05 S-10 KST 연속일과 월요일부터의 주간 시간이 도메인 규칙과 일치해요', async () => {
    repository.books.list.mockReturnValue([first]);
    repository.sessions.list.mockReturnValue([
        session('today', '2026-11-01T15:00:00Z', 26 * 3600, { source: 'MANUAL' }),
        session('yesterday1', '2026-11-01T14:59:00Z', 300),
        session('yesterday2', '2026-11-01T09:00:00Z', 300),
        session('under-ten-minutes', '2026-10-31T09:00:00Z', 599),
        session('deleted', '2026-11-02T01:00:00Z', 3600, { deleted: true }),
        session('future', '2026-11-02T15:00:00Z', 3600),
    ]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('2일')).toBeOnTheScreen();
    expect(screen.getByText('26시간 0분')).toBeOnTheScreen();
});

test('FR-05 FR-10 S-10 S-80 홈 연속일은 같은 기록의 마이 현재 연속일과 같고 9분 59초인 날과 삭제한 책의 기록은 세지 않아요', async () => {
    const removed = { ...second, deleted: true };
    const books = [first, removed];
    const sessions = [
        // 오늘(11월 2일) 9분 59초는 아직 읽은 날이 아니므로 어제까지의 연속을 보여 준다.
        session('today', '2026-11-02T01:00:00Z', 599),
        session('yesterday', '2026-11-01T01:00:00Z', 600),
        session('two-days-ago', '2026-10-31T01:00:00Z', 300),
        session('two-days-ago-more', '2026-10-31T02:00:00Z', 300),
        // 삭제한 책의 기록만 있는 10월 30일은 끊긴 날이다.
        session('removed-book', '2026-10-30T01:00:00Z', 3600, { bookId: removed.id }),
        session('four-days-ago', '2026-10-29T01:00:00Z', 600),
    ];
    repository.books.list.mockReturnValue(books);
    repository.sessions.list.mockReturnValue(sessions);
    await renderRouter(routes, { initialUrl: '/' });
    // 마이(S-80)는 같은 readingStreak의 current를 "N일 연속 독서 중"으로 보여 준다.
    const my = readingStreak(sessions, books, kstDate(now));
    expect(my).toEqual({ current: 2, best: 2 });
    expect(screen.getByText(`${my.current}일`)).toBeOnTheScreen();
});

test('NFR-04 FR-04 S-10 기록 변경으로 선택한 책이 없어지면 남은 책으로 갱신하고 구독을 해제해요', async () => {
    repository.books.list.mockReturnValue([first, second]);
    const rendered = await renderRouter(routes, { initialUrl: '/' });
    await fireEvent.press(screen.getByRole('radio', { name: '두 번째 책, 지은이' }));
    repository.books.list.mockReturnValue([first]);
    await act(async () => changed());
    expect(screen.getByRole('button', { name: '첫 번째 책 독서 시작하기' })).toBeOnTheScreen();
    repository.books.list.mockReturnValue([book('done', '완독한 책', 'DONE')]);
    await act(async () => changed());
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByText('읽는 중인 책이 없어요. 읽을 책을 등록해 주세요.')).toBeOnTheScreen();
    // #166 읽는 중인 책이 없어도 아래 책 등록 칸으로 등록할 수 있다.
    await fireEvent.press(screen.getByRole('button', { name: '책 등록하기' }));
    expect(screen).toHavePathname('/book-add');
    await rendered.unmount();
    expect(unsubscribe).toHaveBeenCalled();
});

test('FR-04 S-10 저장소 초기화 또는 읽기 오류에서 재시도할 수 있어요', async () => {
    jest.mocked(initializeDatabase).mockRejectedValueOnce(new Error('DB 실패'));
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByRole('alert')).toHaveTextContent('독서 기록을 불러오지 못했어요.');
    repository.books.list.mockImplementationOnce(() => { throw new Error('읽기 실패'); });
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('0일')).toBeOnTheScreen();
});

test('FR-05 S-10 앱 복귀 시 KST 날짜와 저장된 기록을 다시 읽어요', async () => {
    let onActive!: (state: AppStateStatus) => void;
    const remove = jest.fn();
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
        onActive = listener; return { remove };
    });
    repository.sessions.list.mockReturnValue([session('today', '2026-11-02T01:00:00Z', 600)]);
    const rendered = await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('1일')).toBeOnTheScreen();
    jest.setSystemTime(Date.parse('2026-11-04T00:00:00+09:00'));
    await act(async () => onActive('active'));
    expect(screen.getByText('0일')).toBeOnTheScreen();
    await rendered.unmount();
    expect(remove).toHaveBeenCalled();
});

test('FR-04 S-10 #171 책 등록은 읽는 중인 책 위 한 줄 하나이고 읽는 중 책이 1권이면 그 책만 보이며 페이지 버튼은 없어요', async () => {
    repository.books.list.mockReturnValue([book('b1', '책 1')]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getAllByRole('button', { name: '책 등록하기' })).toHaveLength(1);
    expect(screen.getByText(/· 바코드로 추가/)).toBeOnTheScreen();
    // #171 화면 순서: 책 등록 줄 → '읽는 중인 책' 제목 → 독서 시작하기
    const order = screen.getAllByRole(/^(button|header)$/, { name: /^(책 등록하기|읽는 중인 책|책 1 독서 시작하기)$/ });
    expect(order.map(node => node.props.accessibilityLabel ?? node.props.children)).toEqual(['책 등록하기', '읽는 중인 책', '책 1 독서 시작하기']);
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: '다음 페이지' })).toBeNull();
});

test('FR-04 S-10 #166 읽는 중인 책은 한 쪽에 2권씩 넘겨 보고 넘긴 책으로 독서를 시작해요', async () => {
    repository.books.list.mockReturnValue([1, 2, 3, 4, 5].map(n => book(`b${n}`, `책 ${n}`)));
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('1 / 3')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel)).toEqual(['책 1, 지은이', '책 2, 지은이']);
    expect(screen.getByRole('button', { name: '이전 페이지' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: '다음 페이지' }));
    expect(screen.getByText('2 / 3')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel)).toEqual(['책 3, 지은이', '책 4, 지은이']);
    await fireEvent.press(screen.getByRole('button', { name: '다음 페이지' }));
    expect(screen.getByText('3 / 3')).toBeOnTheScreen();
    expect(screen.getAllByRole('radio')).toHaveLength(1);
    expect(screen.getByRole('button', { name: '다음 페이지' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('radio', { name: '책 5, 지은이' }));
    await fireEvent.press(screen.getByRole('button', { name: '책 5 독서 시작하기' }));
    expect(screen).toHavePathname('/reading-start');
});

test('FR-04 S-10 #166 읽은 적 없는 책끼리는 최근에 등록한 책부터 보여 주고 맨 앞 책이 처음 골라져 있어요', async () => {
    repository.books.list.mockReturnValue([
        { ...book('old', '먼저 등록한 책'), createdAt: now - 2000 },
        { ...book('new', '나중에 등록한 책'), createdAt: now },
        { ...book('mid', '중간에 등록한 책'), createdAt: now - 1000 },
    ]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel)).toEqual(['나중에 등록한 책, 지은이', '중간에 등록한 책, 지은이']);
    expect(screen.getByRole('radio', { name: '나중에 등록한 책, 지은이' })).toBeChecked();
    // 읽은 기록이 없으면 '최근에 읽음' 표시는 없다.
    expect(screen.queryByText(/최근에 읽음/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: '다음 페이지' }));
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel)).toEqual(['먼저 등록한 책, 지은이']);
});

test('FR-05 S-10 #161 인사와 이번 주 7일 칸을 보여 주고 10분 이상 읽은 날만 읽은 날로 표시해요', async () => {
    repository.books.list.mockReturnValue([first]);
    // 2026-11-02(월)은 오늘이다. 화요일 이후는 아직 오지 않은 날이다.
    repository.sessions.list.mockReturnValue([session('today', '2026-11-02T01:00:00Z', 600)]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.getByText('오늘도 한 페이지 읽어 볼까요?')).toBeOnTheScreen();
    expect(screen.getByLabelText('연속 독서 1일')).toBeOnTheScreen();
    expect(screen.getByLabelText('이번 주 읽은 시간 0시간 10분')).toBeOnTheScreen();
    expect(screen.getByLabelText('월요일, 읽은 날, 오늘')).toBeOnTheScreen();
    expect(screen.getByLabelText('화요일, 아직 오지 않은 날')).toBeOnTheScreen();
    expect(screen.getByLabelText('일요일, 아직 오지 않은 날')).toBeOnTheScreen();
});

test('FR-02 S-10 #166 가장 최근에 읽은 책이 맨 앞에 \'최근에 읽음\'으로 골라져 있어 바로 독서를 시작해요', async () => {
    repository.books.list.mockReturnValue([first, second, book('new', '새로 등록한 책'), book('done', '완독한 책', 'DONE')]);
    repository.sessions.list.mockReturnValue([
        session('done', '2026-11-01T02:00:00Z', 600, { bookId: 'done' }),
        session('older', '2026-11-01T03:00:00Z', 600),
        session('latest', '2026-11-02T01:00:00Z', 600, { bookId: second.id }),
    ]);
    await renderRouter(routes, { initialUrl: '/' });
    // '최근에 읽은 책' 섹션은 따로 없다.
    expect(screen.queryByRole('header', { name: '최근에 읽은 책' })).toBeNull();
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel))
        .toEqual(['두 번째 책, 지은이, 최근에 읽음 · 오늘', '첫 번째 책, 지은이']);
    expect(screen.getAllByText(/최근에 읽음/)).toHaveLength(1);
    expect(screen.getByRole('radio', { name: '두 번째 책, 지은이, 최근에 읽음 · 오늘' })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: '두 번째 책 독서 시작하기' }));
    expect(screen).toHavePathname('/reading-start');
    expect(screen.getByRole('header')).toHaveTextContent(JSON.stringify({ bookId: second.id }));
});

test('FR-02 S-10 #166 가장 최근에 읽은 책을 완독하면 \'최근에 읽음\'이 사라지고 다른 책을 새로 읽으면 다시 붙어요', async () => {
    const sessions = [
        session('older', '2026-11-01T01:00:00Z', 600),
        session('done', '2026-11-02T01:00:00Z', 600, { bookId: 'done' }),
    ];
    repository.books.list.mockReturnValue([first, second, book('done', '방금 완독한 책', 'DONE')]);
    repository.sessions.list.mockReturnValue(sessions);
    await renderRouter(routes, { initialUrl: '/' });
    // 목록은 여전히 읽은 순(첫 번째 책이 맨 앞)이지만, 가장 최근에 읽은 책은 완독해서 표시가 없다.
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel)).toEqual(['첫 번째 책, 지은이', '두 번째 책, 지은이']);
    expect(screen.queryByText(/최근에 읽음/)).toBeNull();
    // 두 번째 책을 새로 읽으면 그 책이 맨 앞에 오고 표시가 붙는다.
    repository.sessions.list.mockReturnValue([...sessions, session('new', '2026-11-02T02:00:00Z', 600, { bookId: second.id })]);
    await act(async () => changed());
    expect(screen.getAllByRole('radio').map(radio => radio.props.accessibilityLabel))
        .toEqual(['두 번째 책, 지은이, 최근에 읽음 · 오늘', '첫 번째 책, 지은이']);
});

test('FR-02 S-10 #166 기록이 없으면 \'최근에 읽음\' 표시를 붙이지 않아요', async () => {
    repository.books.list.mockReturnValue([first]);
    await renderRouter(routes, { initialUrl: '/' });
    expect(screen.queryByText(/최근에 읽음/)).toBeNull();
    expect(screen.getByRole('radio', { name: '첫 번째 책, 지은이' })).toBeChecked();
});

test('FR-10 S-10 #161 마이에서 저장해 둔 닉네임이 있으면 인사에 넣어요(서버 요청 없음)', async () => {
    jest.mocked(tokenStorage.getSession).mockResolvedValue({ accessToken: 'token', expiresAt: '2026-12-31T00:00:00Z', userId: 'reader' });
    jest.mocked(Storage.getItemSync).mockImplementation(key => key === 'my-profile:reader'
        ? JSON.stringify({ id: 'reader', nickname: '책산책', rankingOptIn: false })
        : null);
    await renderRouter(routes, { initialUrl: '/' });
    expect(await screen.findByText('책산책님, 오늘도 한 페이지 읽어 볼까요?')).toBeOnTheScreen();
});

test('FR-04 S-10 앞표지가 있으면 사진을, 불러오지 못하면 기본 표지를 보여 줘요', async () => {
    repository.books.list.mockReturnValue([{ ...first, coverUrl: 'https://image.yes24.com/goods/1/L' }]);
    await renderRouter(routes, { initialUrl: '/' });
    const cover = screen.getByTestId('book-cover-image');
    await fireEvent(cover, 'error');
    expect(screen.queryByTestId('book-cover-image')).toBeNull();
    expect(screen.getByTestId('book-cover-default')).toBeOnTheScreen();
});
