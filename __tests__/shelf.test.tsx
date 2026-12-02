import { Alert, StyleSheet, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { act } from '@testing-library/react-native';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import ShelfScreen from '../app/(tabs)/shelf';
import BookDetailScreen from '../app/book/[id]/index';
import BookEditScreen from '../app/book/[id]/edit';
import BookLayout from '../app/book/_layout';
import RootLayout from '../app/_layout';
import AuthLayout from '../app/(auth)/_layout';
import TabLayout from '../app/(tabs)/_layout';
import { useAuth } from '../src/auth/AuthProvider';
import { queryClient } from '../src/api/queryClient';
import { initializeDatabase, prepareRecordDatabase } from '../src/db/client';
import { createRecordRepository, type RecordRepository, type SaveInput } from '../src/db/repository';
import type { BookRecord } from '../src/db/schema';
import { memorySQLite } from '../src/db/__tests__/sqliteAdapter';
import { spineThicknessScale } from '../src/domain/spineRules';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('../src/db/client', () => ({ ...jest.requireActual('../src/db/client'), initializeDatabase: jest.fn() }));
jest.mock('../src/sync/runtime', () => ({ startRecordSync: jest.fn(), subscribeReviewsSynced: jest.fn(() => jest.fn()) }));
jest.mock('../src/sync', () => ({ syncAfterLogin: jest.fn(), stopRecordSync: jest.fn(), getSyncState: jest.fn(() => ({ status: 'idle', failedCount: 0 })), subscribeSyncState: jest.fn(() => jest.fn()) }));
jest.mock('../src/auth/AuthProvider', () => ({ AuthProvider: ({ children }: PropsWithChildren) => children, useAuth: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn(), useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));

const id = '00000000-0000-4000-8000-000000000001';
const sessionId = '00000000-0000-4000-8000-000000000002';
const reviewId = '00000000-0000-4000-8000-000000000003';
const book: SaveInput<BookRecord> = { id, title: '데미안', author: '헤르만 헤세', isbn: null, publisher: null, totalPages: 240, currentPage: 84, genre: '소설/시', status: 'READING', coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0, completedAt: null };
function ReadingStartTarget() {
    const { bookId } = useLocalSearchParams<{ bookId: string }>();
    return <Text>독서 시작 연결: {bookId}</Text>;
}
const routes = { shelf: ShelfScreen, 'book/_layout': BookLayout, 'book/[id]/index': BookDetailScreen, 'book/[id]/edit': BookEditScreen, 'reading-start': ReadingStartTarget };
// 인증 상태만 대체하고 루트의 실제 Protected 등록과 book 중첩 스택을 함께 검증한다.
function protectedRoutes() {
    return { _layout: RootLayout,
        '(auth)/_layout': AuthLayout, '(auth)/index': () => <Text>로그인이 필요해요.</Text>,
        '(auth)/login': () => <Text>로그인</Text>, '(auth)/signup': () => <Text>회원가입</Text>, '(auth)/onboarding': () => <Text>사용법 안내</Text>,
        '(tabs)/_layout': TabLayout, '(tabs)/index': () => <Text>인증된 홈</Text>, '(tabs)/shelf': ShelfScreen,
        '(tabs)/calendar': () => <Text>캘린더</Text>, '(tabs)/lounge': () => <Text>라운지</Text>, '(tabs)/my': () => <Text>마이</Text>,
        'book-add/index': () => <Text>책 등록</Text>,
        'book/_layout': BookLayout, 'book/[id]/index': BookDetailScreen, 'book/[id]/edit': BookEditScreen,
        'reading-start': () => <Text>독서 타이머</Text> };
}
let memory: ReturnType<typeof memorySQLite>;
let repository: RecordRepository;

beforeEach(async () => {
    memory = memorySQLite();
    const { db } = await prepareRecordDatabase(memory.sqlite);
    repository = createRecordRepository(db, () => 100000);
    jest.mocked(initializeDatabase).mockResolvedValue({ db, repository });
    jest.mocked(useAuth).mockReturnValue({ status: 'signedOut', retry: jest.fn(), recoverSession: jest.fn(), completeOnboarding: jest.fn(), signIn: jest.fn(), signOut: jest.fn() });
});
afterEach(() => { memory.connection.close(); queryClient.clear(); jest.restoreAllMocks(); });

test.each(['', '/edit'])('FR-10 S-31 S-34 로그아웃 상태의 책 딥링크 %s는 Protected 가드가 차단해요', async suffix => {
    repository.books.save(book);
    const get = jest.spyOn(repository.books, 'get');
    await renderRouter(protectedRoutes(), { initialUrl: `/book/${id}${suffix}` });
    expect(await screen.findByText('로그인이 필요해요.')).toBeOnTheScreen();
    expect(screen).toHaveSegments(['(auth)']);
    expect(screen.queryByRole('button', { name: '정보 편집' })).toBeNull();
    expect(screen.queryByRole('button', { name: '저장' })).toBeNull();
    expect(get).not.toHaveBeenCalled();
});

test('FR-10 S-31 로그인 상태는 같은 Protected 가드 안에서 책 상세를 열 수 있어요', async () => {
    repository.books.save(book);
    jest.mocked(useAuth).mockReturnValue({ ...useAuth(), status: 'signedIn' });
    await renderRouter(protectedRoutes(), { initialUrl: `/book/${id}` });
    expect(await screen.findByRole('header', { name: '데미안' })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/book/${id}`);
});

test('FR-04 S-30 빈 책장은 홈 등록 안내를 보여 줘요', async () => {
    await renderRouter(routes, { initialUrl: '/shelf' });
    expect(await screen.findByText('아직 책장에 책이 없어요. 홈에서 읽는 책이나 읽고 싶은 책을 등록해 주세요.')).toBeOnTheScreen();
});

test('FR-04 S-30 장르 전체는 책장 하나에 고정 장르 순서대로 꽂고 세 종류 상태 라벨을 보여 줘요', async () => {
    repository.books.save({ ...book, genre: '과학/IT', status: 'DONE' });
    repository.books.save({ ...book, id: sessionId, title: '읽고 싶은 소설', status: 'WANT' });
    repository.books.save({ ...book, id: reviewId, title: '읽는 소설' });
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 3권' });
    // 장르 칸 없이 '책장' 제목과 '전체' 제목 두 개만 있어요.
    const headings = screen.getAllByRole('header');
    expect(headings).toHaveLength(2);
    expect(headings[1]).toHaveTextContent('전체 · 3권');
    // 책장 하나 안에서 소설/시 책이 과학/IT 책보다 먼저 꽂혀요.
    const spines = screen.getAllByRole('button', { name: /책 상세 보기$/ }).map(spine => spine.props.accessibilityLabel as string);
    expect(spines.findIndex(label => label.startsWith('읽는 소설'))).toBeLessThan(spines.findIndex(label => label.startsWith('데미안')));
    expect(spines.findIndex(label => label.startsWith('읽고 싶은 소설'))).toBeLessThan(spines.findIndex(label => label.startsWith('데미안')));
    // 상태 필터는 제목 줄의 [상태] 버튼을 눌러 시트에서 고르고, 세 종류 상태와 권수를 보여 줘요.
    await fireEvent.press(screen.getByRole('button', { name: '상태 선택, 지금은 전체' }));
    expect(await screen.findByRole('button', { name: '읽는 중 1권' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '읽고 싶은 책 1권' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '완독 1권' }));
    // 고른 상태는 제목에 보여요.
    expect(await screen.findByRole('header', { name: '완독 · 1권' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '상태 선택, 지금은 완독' })).toBeOnTheScreen();
});

test('FR-04 S-30 책 검색은 책장을 그대로 두고 제목·저자로 찾은 책을 검색창 아래 목록으로 보여 줘요', async () => {
    repository.books.save(book);
    repository.books.save({ ...book, id: sessionId, title: '불편한 편의점', author: '김호연' });
    repository.books.save({ ...book, id: reviewId, title: '코스모스', author: '칼 세이건', genre: '과학/IT', status: 'WANT' });
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 3권' });
    const spineCount = () => screen.queryAllByRole('button', { name: /책 상세 보기$/ }).length;
    const results = () => screen.queryAllByRole('button', { name: /, (읽는 중|완독|읽고 싶은 책)$/ }).map(row => (row.props.accessibilityLabel as string).split(',')[0]);

    // 검색창은 처음부터 '책장' 제목 옆에 있고, 검색어가 없으면 목록도 없어요.
    const input = screen.getByLabelText('책장 검색어');
    expect(screen.queryByTestId('shelf-search-results')).toBeNull();

    await fireEvent.changeText(input, '헤세');
    expect(await screen.findByLabelText('찾은 책 1권')).toBeOnTheScreen();
    expect(results()).toEqual(['데미안']);
    // 책장과 제목 줄은 검색어로 바뀌지 않아요.
    expect(spineCount()).toBe(3);
    expect(screen.getByRole('header', { name: '전체 · 3권' })).toBeOnTheScreen();

    // 띄어쓰기를 빼고 써도 찾아요.
    await fireEvent.changeText(input, '불편한편의점');
    await waitFor(() => expect(results()).toEqual(['불편한 편의점']));

    await fireEvent.changeText(input, '없는 책');
    expect(await screen.findByText("'없는 책'에 맞는 책이 없어요.")).toBeOnTheScreen();
    expect(spineCount()).toBe(3);

    await fireEvent.press(screen.getByRole('button', { name: '검색어 지우기' }));
    await waitFor(() => expect(screen.queryByTestId('shelf-search-results')).toBeNull());

    // 결과를 누르면 책 상세로 가요.
    await fireEvent.changeText(input, '세이건');
    await fireEvent.press(await screen.findByRole('button', { name: '코스모스, 칼 세이건, 읽고 싶은 책' }));
    expect(await screen.findByRole('header', { name: '코스모스' })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/book/${reviewId}`);
});

/** #169 PanResponder가 읽는 touchHistory. 손가락 하나가 (prevX, prevY)에서 (x, y)로 time에 움직였다. */
function touchHistory(prevX: number, x: number, time: number, y = 300, prevY = 300) {
    return {
        numberActiveTouches: 1, indexOfSingleActiveTouch: 0, mostRecentTimeStamp: time,
        touchBank: [{
            touchActive: true, startPageX: 200, startPageY: 300, startTimeStamp: 1,
            currentPageX: x, currentPageY: y, currentTimeStamp: time,
            previousPageX: prevX, previousPageY: prevY, previousTimeStamp: time - 1,
        }],
    };
}
/** #169 책장 영역을 옆으로 민다(캘린더 밀기 테스트와 같은 방식). 반환값은 책장이 제스처를 가져갔는지다. */
async function swipeShelf(dx: number, { duration = 500, claimDy = 0 } = {}) {
    const handlers = () => screen.getByTestId('shelf-case').props;
    const claim = Math.sign(dx) * 20;
    const claimed: boolean = handlers().onMoveShouldSetResponderCapture({ touchHistory: touchHistory(200, 200 + claim, 10, 300 + claimDy) });
    if (!claimed) return false;
    await act(async () => {
        handlers().onResponderGrant({ touchHistory: touchHistory(200, 200 + claim, 10) });
        const end = touchHistory(200 + claim, 200 + claim + dx, 10 + duration);
        handlers().onResponderMove({ touchHistory: end });
        handlers().onResponderRelease({ touchHistory: end });
    });
    return true;
}
/** #169 책장이 두 쪽 이상 되도록 책을 많이 꽂는다. */
function saveManyBooks(count = 120) {
    for (let n = 0; n < count; n += 1) {
        repository.books.save({ ...book, id: `00000000-0000-4000-8000-1${String(n).padStart(11, '0')}`, title: `책 ${n}` });
    }
}
const pageText = () => screen.getByLabelText(/^책장 \d+쪽 중 \d+쪽$/);

test('FR-04 S-30 책장이 한 쪽뿐이면 쪽 넘김 버튼과 쪽 표시를 숨겨요', async () => {
    repository.books.save(book);
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 1권' });
    expect(screen.queryByRole('button', { name: '이전 책장' })).toBeNull();
    expect(screen.queryByRole('button', { name: '다음 책장' })).toBeNull();
    expect(screen.queryByLabelText(/^책장 \d+쪽 중/)).toBeNull();
});

test('FR-04 S-30 책장 아래 쪽 넘김 버튼으로 쪽을 옮기고 첫·마지막 쪽에서는 해당 버튼이 비활성이에요', async () => {
    saveManyBooks();
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 120권' });
    const pages = Number((pageText().props.accessibilityLabel as string).match(/^책장 (\d+)쪽/)?.[1]);
    expect(pages).toBeGreaterThan(1);
    expect(pageText()).toHaveTextContent(`1 / ${pages}`);
    expect(screen.getByRole('button', { name: '이전 책장' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '다음 책장' })).toBeEnabled();

    await fireEvent.press(screen.getByRole('button', { name: '다음 책장' }));
    expect(pageText()).toHaveTextContent(`2 / ${pages}`);
    expect(screen.getByRole('button', { name: '이전 책장' })).toBeEnabled();

    for (let n = 2; n < pages; n += 1) await fireEvent.press(screen.getByRole('button', { name: '다음 책장' }));
    expect(pageText()).toHaveTextContent(`${pages} / ${pages}`);
    expect(screen.getByRole('button', { name: '다음 책장' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: '이전 책장' }));
    expect(pageText()).toHaveTextContent(`${pages - 1} / ${pages}`);
});

test('FR-04 S-30 책장을 왼쪽으로 밀면 다음 쪽, 오른쪽으로 밀면 이전 쪽으로 가고 세로 움직임은 가져가지 않아요', async () => {
    saveManyBooks();
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 120권' });
    const pages = Number((pageText().props.accessibilityLabel as string).match(/^책장 (\d+)쪽/)?.[1]);

    // 첫 쪽에서 오른쪽으로 밀어도 그대로예요.
    expect(await swipeShelf(120)).toBe(true);
    expect(pageText()).toHaveTextContent(`1 / ${pages}`);
    // 왼쪽으로 밀면 다음 쪽, 오른쪽으로 밀면 이전 쪽이에요.
    expect(await swipeShelf(-120)).toBe(true);
    expect(pageText()).toHaveTextContent(`2 / ${pages}`);
    expect(await swipeShelf(120)).toBe(true);
    expect(pageText()).toHaveTextContent(`1 / ${pages}`);
    // 조금만 밀면 제자리, 짧게 빨리 튕기면 넘어가요.
    expect(await swipeShelf(-30, { duration: 600 })).toBe(true);
    expect(pageText()).toHaveTextContent(`1 / ${pages}`);
    expect(await swipeShelf(-50, { duration: 50 })).toBe(true);
    expect(pageText()).toHaveTextContent(`2 / ${pages}`);
    // 세로로 더 많이 움직이면 세로 스크롤에 맡기고 가져가지 않아요.
    expect(await swipeShelf(-120, { claimDy: 30 })).toBe(false);
    expect(pageText()).toHaveTextContent(`2 / ${pages}`);
    // 밀기를 마친 뒤에도 책등은 그대로 눌러 상세로 갈 수 있어요.
    await fireEvent.press(screen.getAllByRole('button', { name: /책 상세 보기$/ })[0]);
    expect(await screen.findByRole('progressbar', { name: '독서 진행' })).toBeOnTheScreen();
});

test('FR-04 S-30 책장을 화면에 맞게 줄이면 책등 폭도 같은 배율로 줄어 main 책장을 통째로 줄인 모양이에요', async () => {
    saveManyBooks();
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 120권' });
    // 폭 345, 높이 512인 자리(위쪽 간격을 줄여 늘어난 12 포함): main 기준 책장은 345×500이에요.
    await act(async () => screen.getByTestId('shelf-area').props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 345, height: 512 } } }));
    const frame = StyleSheet.flatten(screen.getByTestId('shelf-case-frame-0').props.style);
    expect(frame.width).toBeLessThan(345);
    // #169 키우기 전 배율(500에서 쪽 넘김 줄 52·그림자 여백 8을 뺀 높이에 맞춤)보다 7% 커요.
    expect(frame.height).toBeCloseTo((500 - 52 - 8) * 1.07, 5);
    // main 비율(345:500)을 그대로 지켜요.
    expect(frame.width / frame.height).toBeCloseTo(345 / 500, 5);
    // 사진 없는 책등 폭 = main 기준 두께 × 같은 배율
    const scale = frame.width / 345;
    const first = `00000000-0000-4000-8000-1${String(0).padStart(11, '0')}`;
    const spine = StyleSheet.flatten(screen.getByTestId(`spine-${first}`).props.style);
    const mainWidth = Math.round(370 * (500 / 1437) * 0.16 * spineThicknessScale(first));
    expect(spine.width).toBeCloseTo(mainWidth * scale, 5);
});

test('FR-04 S-30 책 위 빈 공간과 옆 책과의 틈도 그 책을 누르는 영역이라 눌러도 책 상세로 가요', async () => {
    repository.books.save(book);
    repository.books.save({ ...book, id: sessionId, title: '불편한 편의점', author: '김호연' });
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByRole('header', { name: '전체 · 2권' });
    const touch = StyleSheet.flatten(screen.getByTestId(`spine-touch-${id}`).props.style);
    const spine = StyleSheet.flatten(screen.getByTestId(`spine-${id}`).props.style);
    const other = StyleSheet.flatten(screen.getByTestId(`spine-touch-${sessionId}`).props.style);
    // 누르는 영역은 보이는 책등보다 위로 높고(칸 높이 전체), 책등은 그 안 바닥에 서 있어요.
    expect(touch.height).toBeGreaterThan(spine.height);
    expect(spine.top).toBeGreaterThan(0);
    expect(spine.top + spine.height).toBeCloseTo(touch.height, 5);
    // 옆 책의 누르는 영역과 겹치지 않고 바로 맞닿아요.
    const [left, right] = touch.left < other.left ? [touch, other] : [other, touch];
    expect(left.left + left.width).toBeCloseTo(right.left, 5);
    // 책 밖 빈 공간을 포함한 누르는 영역을 눌러도 그 책 상세로 가요.
    await fireEvent.press(screen.getByTestId(`spine-touch-${id}`));
    expect(await screen.findByRole('header', { name: '데미안' })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/book/${id}`);
});

test('FR-04 S-30 책이 없으면 책 검색창을 보여 주지 않아요', async () => {
    await renderRouter(routes, { initialUrl: '/shelf' });
    await screen.findByText('아직 책장에 책이 없어요. 홈에서 읽는 책이나 읽고 싶은 책을 등록해 주세요.');
    expect(screen.queryByLabelText('책장 검색어')).toBeNull();
});

test('FR-04 S-30 책장 책등에서 상세로 이동하고 쪽수·누적 시간·한줄평을 보여 줘요', async () => {
    repository.books.save(book);
    repository.sessions.save({ id: sessionId, bookId: id, startedAt: 0, endedAt: 61000, activeSeconds: 61, startPage: 0, endPage: 84, source: 'TIMER' });
    repository.reviews.save({ id: reviewId, bookId: id, oneLine: '나를 돌아봤어요.', body: null, visibility: 'PRIVATE', publishedAt: null });
    await renderRouter(routes, { initialUrl: '/shelf' });
    expect(await screen.findByRole('header', { name: '전체 · 1권' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '데미안, 헤르만 헤세, 읽는 중, 책 상세 보기' }));
    expect(await screen.findByRole('progressbar', { name: '독서 진행' })).toHaveAccessibilityValue({ text: '84 / 240쪽' });
    expect(screen.getByText('누적 독서 시간 · 0시간 1분 1초')).toBeOnTheScreen();
    expect(screen.getByText('나를 돌아봤어요.')).toBeOnTheScreen();
});

test('#75 S-31 책 상세에는 독후감이 아닌 최신 한줄평을 보여 줘요', async () => {
    repository.books.save(book);
    repository.reviews.save({ id: reviewId, bookId: id, oneLine: '처음 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    repository.reviews.save({ id: '00000000-0000-4000-8000-0000000000aa', bookId: id, oneLine: null, body: '독후감', visibility: 'PRIVATE', publishedAt: null });
    repository.reviews.save({ id: reviewId, bookId: id, oneLine: '고친 한줄평', body: null, visibility: 'PRIVATE', publishedAt: null });
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    expect(await screen.findByText('고친 한줄평')).toBeOnTheScreen();
    expect(screen.queryByText('처음 한줄평')).toBeNull();
    expect(screen.queryByText('독후감')).toBeNull();
});

test.each(['WANT', 'DONE'] as const)('FR-17 S-32 S-33 %s 책을 읽기 시작하면 로컬 상태와 동기화 대기를 저장해요', async status => {
    const first = repository.books.save({ ...book, status, completedCount: 1, completedAt: 100 });
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    await fireEvent.press(await screen.findByRole('button', { name: status === 'WANT' ? '읽기 시작' : '다시 읽기' }));
    await waitFor(() => expect(repository.books.get(id)).toMatchObject({ status: 'READING', currentPage: 84, completedCount: 1, completedAt: 100, syncPending: true, localVersion: first.localVersion + 1 }));
    expect(await screen.findByText(`독서 시작 연결: ${id}`)).toBeOnTheScreen();
    expect(screen.queryByText(/회차/)).toBeNull();
});

test('FR-04 S-31 이어서 읽기는 같은 책 ID로 독서 시작에 연결해요', async () => {
    repository.books.save(book);
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    await fireEvent.press(await screen.findByRole('button', { name: '이어서 읽기' }));
    expect(await screen.findByText(`독서 시작 연결: ${id}`)).toBeOnTheScreen();
});

test('FR-04 S-31 완독 표시 후 S-33에서 회차 없이 다시 읽기를 제공해요', async () => {
    repository.books.save(book);
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    await fireEvent.press(await screen.findByRole('checkbox', { name: '완독으로 표시' }));
    expect(alert).toHaveBeenCalledWith('완독으로 표시할까요?', expect.stringContaining('데미안'), expect.any(Array));
    expect(repository.books.get(id)?.status).toBe('READING');
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.find(button => button.text === '완독')?.onPress?.(); });
    expect(repository.books.get(id)).toMatchObject({ status: 'DONE', currentPage: 240, completedCount: 1, syncPending: true });
    expect(await screen.findByRole('button', { name: '다시 읽기' })).toBeOnTheScreen();
    expect(screen.queryByText(/회차/)).toBeNull();
});

test('FR-01 S-34 편집 검증 오류 후 제목·전체 쪽수·선택 장르를 같은 UUID로 저장해요', async () => {
    repository.books.save(book);
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    await fireEvent.press(await screen.findByRole('button', { name: '정보 편집' }));
    await fireEvent.changeText(screen.getByLabelText('전체 쪽수'), '83');
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/84쪽 이상/);
    expect(repository.books.get(id)?.totalPages).toBe(240);
    await fireEvent.changeText(screen.getByLabelText('전체 쪽수'), '300');
    await fireEvent.changeText(screen.getByLabelText('제목'), '새 제목');
    await fireEvent.press(screen.getByRole('radio', { name: '인문/사회' }));
    expect(screen.getByRole('radio', { name: '인문/사회' })).toBeChecked();
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(repository.books.get(id)).toMatchObject({ id, title: '새 제목', totalPages: 300, genre: '인문/사회', currentPage: 84, syncPending: true });
    expect(await screen.findByRole('header', { name: '새 제목' })).toBeOnTheScreen();
});

test.each(['저장', '뒤로 가기'])('FR-04 S-34 편집 %s 뒤 Android 뒤로 이동은 중복 상세 없이 책장으로 돌아가요', async action => {
    repository.books.save(book);
    await renderRouter(routes, { initialUrl: '/shelf' });
    await fireEvent.press(await screen.findByRole('button', { name: '데미안, 헤르만 헤세, 읽는 중, 책 상세 보기' }));
    await fireEvent.press(await screen.findByRole('button', { name: '정보 편집' }));
    await fireEvent.press(await screen.findByRole('button', { name: action }));
    expect(await screen.findByRole('header', { name: '데미안' })).toBeOnTheScreen();
    await act(async () => router.back());
    expect(screen).toHavePathname('/shelf');
    expect(await screen.findByRole('header', { name: '책장' })).toBeOnTheScreen();
});

test.each(['뒤로 가기', '삭제'])('FR-04 D-01 S-31 %s 이동은 기존 책장으로 돌아가고 중복 탭을 남기지 않아요', async action => {
    repository.books.save(book);
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: '/shelf' });
    await fireEvent.press(await screen.findByRole('button', { name: '데미안, 헤르만 헤세, 읽는 중, 책 상세 보기' }));
    if (action === '삭제') {
        await fireEvent.press(await screen.findByRole('button', { name: '정보 편집' }));
        await fireEvent.press(await screen.findByRole('button', { name: '데미안 책 삭제' }));
        await act(async () => { alert.mock.calls[0][2]?.find(button => button.text === '삭제')?.onPress?.(); });
    } else {
        await fireEvent.press(await screen.findByRole('button', { name: '뒤로 가기' }));
    }
    expect(screen).toHavePathname('/shelf');
    expect(await screen.findByRole('header', { name: '책장' })).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
});

test('FR-01 D7 S-34 완독 책 전체 쪽수 증가는 안내하고 지난 쪽과 완독 날짜를 보존해요', async () => {
    repository.books.save({ ...book, status: 'DONE', currentPage: 240, completedAt: 100, completedCount: 1 });
    await renderRouter(routes, { initialUrl: `/book/${id}/edit` });
    await fireEvent.changeText(await screen.findByLabelText('전체 쪽수'), '300');
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/다시 읽기를 시작한 뒤 편집/);
    expect(repository.books.get(id)).toMatchObject({ totalPages: 240, currentPage: 240, status: 'DONE', completedAt: 100, completedCount: 1 });
});

test('FR-01 S-34 복원된 완독 책의 현재 쪽이 전체보다 작아도 제목 편집은 저장해요', async () => {
    repository.books.save({ ...book, status: 'DONE', completedAt: 100, completedCount: 1 });
    await renderRouter(routes, { initialUrl: `/book/${id}/edit` });
    await fireEvent.changeText(await screen.findByLabelText('제목'), '복원한 책 제목');
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByRole('header', { name: '복원한 책 제목' })).toBeOnTheScreen();
    expect(repository.books.get(id)).toMatchObject({ title: '복원한 책 제목', status: 'DONE', currentPage: 84, totalPages: 240, completedAt: 100, completedCount: 1 });
});

test('FR-04 D-01 S-30 삭제 취소는 유지하고 확인하면 책장에서 사라져도 tombstone은 남아요', async () => {
    const original = repository.books.save(book);
    repository.sessions.save({ id: sessionId, bookId: id, startedAt: 0, endedAt: 61000, activeSeconds: 61, startPage: 0, endPage: 84, source: 'TIMER' });
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    await fireEvent.press(await screen.findByRole('button', { name: '정보 편집' }));
    await fireEvent.press(await screen.findByRole('button', { name: '데미안 책 삭제' }));
    expect(alert).toHaveBeenCalledWith('책을 삭제할까요?', expect.stringContaining('데미안'), expect.any(Array));
    expect(repository.books.get(id)).not.toBeNull();
    const actions = alert.mock.calls[0][2]!;
    await act(async () => { actions.find(action => action.text === '삭제')?.onPress?.(); });
    expect(await screen.findByText('아직 책장에 책이 없어요. 홈에서 읽는 책이나 읽고 싶은 책을 등록해 주세요.')).toBeOnTheScreen();
    expect(repository.books.get(id)).toBeNull();
    expect(repository.books.get(id, true)).toMatchObject({ deleted: true, syncPending: true, localVersion: original.localVersion + 1 });
    expect(repository.sessions.get(sessionId, true)).toMatchObject({ deleted: true, syncPending: true });
});

test('FR-04 S-31 삭제된 책의 직접 경로는 빈 상태로 안내해요', async () => {
    repository.books.save(book);
    repository.books.softDelete(id);
    await renderRouter(routes, { initialUrl: `/book/${id}` });
    expect(await screen.findByText('책을 찾을 수 없어요. 삭제된 책인지 확인해 주세요.')).toBeOnTheScreen();
});

test('NFR-04 S-30 저장소 초기화에 실패해도 재시도할 수 있어요', async () => {
    jest.mocked(initializeDatabase).mockRejectedValueOnce(new Error('저장소 오류'));
    await renderRouter(routes, { initialUrl: '/shelf' });
    expect(await screen.findByRole('alert')).toHaveTextContent('책장을 불러오지 못했어요.');
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(await screen.findByText('아직 책장에 책이 없어요. 홈에서 읽는 책이나 읽고 싶은 책을 등록해 주세요.')).toBeOnTheScreen();
});

test('FR-01 S-34 편집 중 기록이 바뀌면 최신 현재 쪽으로 검증하고 취소는 저장하지 않아요', async () => {
    repository.books.save(book);
    await renderRouter(routes, { initialUrl: `/book/${id}/edit` });
    await fireEvent.changeText(await screen.findByLabelText('전체 쪽수'), '100');
    await act(async () => { repository.books.save({ ...book, currentPage: 120 }); });
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/120쪽 이상/);
    await fireEvent.changeText(screen.getByLabelText('제목'), '취소할 제목');
    await fireEvent.press(screen.getByRole('button', { name: '뒤로 가기' }));
    expect(await screen.findByRole('header', { name: '데미안' })).toBeOnTheScreen();
    expect(repository.books.get(id)).toMatchObject({ title: '데미안', currentPage: 120, totalPages: 240 });
});

test('NFR-04 S-34 기기 쓰기가 실패하면 입력을 보존해 다시 저장할 수 있어요', async () => {
    repository.books.save(book);
    await renderRouter(routes, { initialUrl: `/book/${id}/edit` });
    await fireEvent.changeText(await screen.findByLabelText('제목'), '바꾼 제목');
    const save = jest.spyOn(repository.books, 'save').mockImplementationOnce(() => { throw new Error('SQLITE_FULL'); });
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(screen.getByRole('alert')).toHaveTextContent('저장하지 못했어요. 기기 저장 공간을 확인하고 다시 시도해 주세요.');
    expect(screen.getByLabelText('제목')).toHaveDisplayValue('바꾼 제목');
    expect(repository.books.get(id)?.title).toBe('데미안');
    save.mockRestore();
    await fireEvent.press(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByRole('header', { name: '바꾼 제목' })).toBeOnTheScreen();
});

test('FR-04 S-30 책등 이미지가 있으면 이미지로 보여 주고 불러오지 못하면 색 책등으로 바꿔요', async () => {
    repository.books.save({ ...book, sideCoverUrl: 'https://image.yes24.com/goods/1/SIDE/L' });
    await renderRouter(routes, { initialUrl: '/shelf' });
    const image = await screen.findByTestId(`spine-image-${id}`);
    expect(screen.queryByText('데\n미\n안')).toBeNull();
    await fireEvent(image, 'error');
    expect(screen.queryByTestId(`spine-image-${id}`)).toBeNull();
    expect(screen.getByText('데\n미\n안')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '데미안, 헤르만 헤세, 읽는 중, 책 상세 보기' })).toBeOnTheScreen();
});

const saveMixedReviews = () => {
    repository.books.save(book);
    repository.reviews.save({ id: reviewId, bookId: id, oneLine: '공개 한줄평', body: null, visibility: 'PUBLIC', publishedAt: null });
    repository.reviews.save({ id: '00000000-0000-4000-8000-000000000004', bookId: id, oneLine: null, body: '비공개 독후감', visibility: 'PRIVATE', publishedAt: null });
};
const mixedMessage = '『데미안』의 감상 중 일부만 공개돼 있어요. 이 책의 감상을 어떻게 할까요?';

test('#89 FR-08 S-31 로그인 상태면 지금 화면 위에 공개 범위가 섞인 책을 고르는 알림을 띄워요', async () => {
    saveMixedReviews();
    jest.mocked(useAuth).mockReturnValue({ ...useAuth(), status: 'signedIn' });
    await renderRouter(protectedRoutes(), { initialUrl: '/shelf' });
    expect(await screen.findByText(mixedMessage)).toBeOnTheScreen();
    expect(screen).toHavePathname('/shelf');
    await fireEvent.press(screen.getByRole('button', { name: '모두 비공개' }));
    expect(screen.queryByText(mixedMessage)).toBeNull();
    expect(repository.reviews.list({ bookId: id }).map(review => review.visibility)).toEqual(['PRIVATE', 'PRIVATE']);
});

test('#89 FR-08 S-31 로그인 전 화면에는 섞인 책 알림을 띄우지 않아요', async () => {
    saveMixedReviews();
    await renderRouter(protectedRoutes(), { initialUrl: '/' });
    expect(await screen.findByText('로그인이 필요해요.')).toBeOnTheScreen();
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(mixedMessage)).toBeNull();
});

test('#89 FR-08 S-46 독서 타이머 화면에 있는 동안에는 섞인 책 알림을 미루고 나가면 띄워요', async () => {
    saveMixedReviews();
    jest.mocked(useAuth).mockReturnValue({ ...useAuth(), status: 'signedIn' });
    await renderRouter(protectedRoutes(), { initialUrl: `/reading-start?bookId=${id}` });
    expect(await screen.findByText('독서 타이머')).toBeOnTheScreen();
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(mixedMessage)).toBeNull();
    await act(async () => router.replace('/shelf'));
    expect(await screen.findByText(mixedMessage)).toBeOnTheScreen();
});
