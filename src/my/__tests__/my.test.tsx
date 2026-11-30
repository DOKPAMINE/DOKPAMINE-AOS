import { preloadReactNative } from '../../__tests__/preloadReactNative';

import { router, Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Alert, AppState, Dimensions, Linking, StyleSheet, Text, type AppStateStatus } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';
import { Camera } from 'expo-camera';
import * as Notifications from 'expo-notifications';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import RootLayout from '../../../app/_layout';
import My from '../../../app/(tabs)/my';
import Settings from '../../../app/settings';
import SettingsLayout from '../../../app/settings/_layout';
import OneLineWrite from '../../../app/book/[id]/review/one-line';
import ReportWrite from '../../../app/book/[id]/review/report';
import Consent from '../../../app/ranking/consent';
import Withdraw from '../../../app/ranking/withdraw';
import { likedBooks, me, patchMe } from '../../api/endpoints';
import { notifyUnauthorized } from '../../api/authEvents';
import { ApiError } from '../../api/errors';
import type { LikedBookGroup, LikedPerson } from '../../api/types';
import { queryClient } from '../../api/queryClient';
import { initializeDatabase, prepareRecordDatabase } from '../../db/client';
import { createRecordRepository, type RecordRepository } from '../../db/repository';
import { memorySQLite } from '../../db/__tests__/sqliteAdapter';
import { subscribeSyncState } from '../../sync';
import type { BookRecord } from '../../db/schema';
import { colors, sizes, spacing, typography } from '../../theme';
import { reviewPreferences } from '../preferences';

// 첫 render가 react-native 컴포넌트 로딩을 떠안아 시간 제한을 넘지 않도록 파일 로딩 단계에서 불러온다(#103).
preloadReactNative();

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn(), useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));
jest.mock('expo-secure-store', () => ({ setItemAsync: jest.fn(), getItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: jest.fn(), setItemSync: jest.fn() } }));
jest.mock('expo-camera', () => ({ Camera: { getCameraPermissionsAsync: jest.fn(), requestCameraPermissionsAsync: jest.fn() } }));
jest.mock('expo-notifications', () => ({ getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: jest.fn(), addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('../../api/endpoints', () => ({ me: jest.fn(), patchMe: jest.fn(), likedBooks: jest.fn() }));
jest.mock('../../db/client', () => ({ ...jest.requireActual('../../db/client'), initializeDatabase: jest.fn(), prepareRecordAccount: jest.fn(async () => {}) }));
jest.mock('../../sync', () => ({ syncAfterLogin: jest.fn(), stopRecordSync: jest.fn(), getSyncState: jest.fn(() => ({ status: 'idle', failedCount: 0 })), subscribeSyncState: jest.fn(() => jest.fn()) }));

const bookId = '00000000-0000-4000-8000-000000000001';
const sessionId = '00000000-0000-4000-8000-000000000002';
const quoteId = '00000000-0000-4000-8000-000000000003';
const reviewId = '00000000-0000-4000-8000-000000000004';
const essayId = '00000000-0000-4000-8000-000000000005';
const novelIds = ['00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000007'];
const hidden = { includeHiddenElements: true };
let sessionCount = 0;
/** 테스트에서 추가한 n번째(1부터) 세션 ID */
const nthSessionId = (n: number) => `00000000-0000-4000-8001-${String(n).padStart(12, '0')}`;
const account = { id: 'reader', username: 'reader_01', nickname: '책산책', rankingOptIn: false };
const stored = new Map<string, string>();
const preferences = new Map<string, string>();
const offlineMessage = '인터넷에 연결되어 있지 않아요. 연결되면 다시 시도해 주세요.';
const routes = {
    _layout: RootLayout,
    '(auth)/_layout': Slot,
    '(auth)/index': () => <Text>로그인 화면</Text>,
    '(tabs)/_layout': Slot,
    '(tabs)/index': () => <Text>홈 화면</Text>,
    '(tabs)/my': My,
    'settings/_layout': SettingsLayout,
    'settings/index': Settings,
    'ranking/_layout': Slot,
    'ranking/index': () => <Text>독서왕 랭킹 화면</Text>,
    'ranking/consent': Consent,
    'ranking/withdraw': Withdraw,
    'book/_layout': Slot,
    'book/[id]/review/one-line': OneLineWrite,
    'book/[id]/review/report': ReportWrite,
    'book/[id]/review/index': () => <Text>감상 목록</Text>,
    'book/[id]/edit': () => <Text>책 정보 수정 화면</Text>,
    'book/[id]/records/[recordId]': () => <Text>기록 수정 화면</Text>,
    'book-add': () => <Text>책 등록</Text>,
    'reading-start': () => <Text>독서 시작</Text>,
    lounge: () => <Text>라운지</Text>,
    'liked-reviews/_layout': Slot,
    'liked-reviews/index': () => <Text>좋아요한 감상 목록 화면</Text>,
};
let memory: ReturnType<typeof memorySQLite>;
let repository: RecordRepository;
let activeCallbacks: ((state: AppStateStatus) => void)[];

function addBook(id: string, title: string, genre: BookRecord['genre'], completedAt: number | null = null) {
    repository.books.save({ id, title, author: `${title} 작가`, isbn: null, publisher: null, totalPages: 240, currentPage: 0, genre,
        status: completedAt === null ? 'READING' : 'DONE', coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false,
        completedCount: completedAt === null ? 0 : 1, completedAt });
}
function addSession(id: string, startedAt: number, seconds: number) {
    repository.sessions.save({ id: nthSessionId(++sessionCount), bookId: id, startedAt, endedAt: startedAt + seconds * 1000,
        activeSeconds: seconds, startPage: 0, endPage: 10, source: 'MANUAL' });
}

beforeEach(async () => {
    jest.clearAllMocks();
    sessionCount = 0;
    stored.clear(); preferences.clear(); queryClient.clear();
    account.rankingOptIn = false;
    account.nickname = '책산책';
    stored.set('dokpamine.accessToken', 'test-token');
    stored.set('dokpamine.authSession', JSON.stringify({ accessToken: 'test-token', expiresAt: '2099-01-01T00:00:00Z', userId: account.id }));
    stored.set('dokpamine.onboardingSeen', 'true');
    jest.mocked(SecureStore.getItemAsync).mockImplementation(async key => stored.get(key) ?? null);
    jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async key => { stored.delete(key); });
    jest.mocked(Storage.getItemSync).mockImplementation(key => preferences.get(key) ?? null);
    jest.mocked(Storage.setItemSync).mockImplementation((key, value) => { preferences.set(key, typeof value === 'function' ? value(preferences.get(key) ?? null) : value); });
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true, isInternetReachable: true } as NetInfoState);
    jest.mocked(me).mockImplementation(async () => ({ ...account }));
    jest.mocked(patchMe).mockImplementation(async body => { Object.assign(account, body); return { ...account }; });
    jest.mocked(likedBooks).mockResolvedValue({ items: [], nextCursor: null });
    jest.mocked(Camera.getCameraPermissionsAsync).mockResolvedValue({ status: 'denied' } as Awaited<ReturnType<typeof Camera.getCameraPermissionsAsync>>);
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ status: 'undetermined' } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
    activeCallbacks = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_event, listener) => {
        activeCallbacks.push(listener);
        return { remove: () => { activeCallbacks = activeCallbacks.filter(callback => callback !== listener); } };
    });
    memory = memorySQLite();
    const { db } = await prepareRecordDatabase(memory.sqlite);
    repository = createRecordRepository(db);
    repository.books.save({ id: bookId, title: '데미안', author: '헤르만 헤세', isbn: null, publisher: null,
        totalPages: 240, currentPage: 240, genre: '소설/시', status: 'DONE', coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 1, completedAt: Date.now() });
    repository.sessions.save({ id: sessionId, bookId, startedAt: Date.now(), endedAt: Date.now() + 5400000,
        activeSeconds: 5400, startPage: 0, endPage: 240, source: 'MANUAL' });
    jest.mocked(initializeDatabase).mockResolvedValue({ db, repository });
});
afterEach(() => { memory.connection.close(); queryClient.clear(); jest.restoreAllMocks(); });

/** #134 S-81 랭킹 스위치. 계정 조회가 끝나 스위치가 켜질 수 있고 참여 상태가 value와 같아질 때까지 기다린다. */
const rankingSwitch = () => screen.getByRole('switch', { name: '독서왕 랭킹 참여' });
const waitForParticipation = (value: boolean) => waitFor(() => {
    expect(rankingSwitch().props.accessibilityState).toEqual({ checked: value, disabled: false });
});

test.each(['book', 'session'] as const)('NFR-04 S-80 거절된 %s의 안내와 저장된 입력의 수정 경로를 제공해요', async kind => {
    const row = kind === 'book' ? repository.books.get(bookId)! : repository.sessions.get(sessionId)!;
    repository.syncRejections.save({ key: `${kind}:${row.id}`, kind, recordId: row.id, bookId,
        localVersion: row.localVersion, message: '저장된 기록의 입력을 확인해 주세요.' });
    await renderRouter(routes, { initialUrl: '/my' });
    expect(await screen.findByText('저장된 기록의 입력을 확인해 주세요.')).toBeOnTheScreen();
    expect(screen.getByText('입력 내용을 보존했어요. 수정한 뒤 다시 동기화해요.')).toBeOnTheScreen();
    expect(within(screen.getByTestId('sync-issues')).getByRole('header', { name: '동기화를 확인해 주세요' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: `데미안 · ${kind === 'book' ? '책 정보 수정' : '기록 시간·쪽수 수정'}` }));
    expect(await screen.findByText(kind === 'book' ? '책 정보 수정 화면' : '기록 수정 화면')).toBeOnTheScreen();
    expect(screen).toHavePathname(kind === 'book' ? `/book/${bookId}/edit` : `/book/${bookId}/records/${sessionId}`);
});

test('FR-10 S-80 닉네임과 누적 기록(총 독서시간·읽은 책·완독)을 전체 기록과 맞게 보여 줘요', async () => {
    // 준비한 기록: 데미안(완독) 5400초에 더해, 작년에 읽은 미완독 책 600초와 삭제한 기록 900초를 둔다.
    addBook(essayId, '산책', '에세이');
    addSession(essayId, Date.parse('2025-03-01T12:00:00+09:00'), 600);
    addSession(essayId, Date.parse('2025-03-02T12:00:00+09:00'), 900);
    repository.sessions.softDelete(nthSessionId(2));
    await renderRouter(routes, { initialUrl: '/my' });
    expect(await screen.findByText('책산책님')).toBeOnTheScreen();
    expect(await screen.findByText('지금까지')).toBeOnTheScreen();
    expect(screen.getByLabelText('총 독서시간 1시간 40분')).toBeOnTheScreen();
    expect(screen.getByLabelText('읽은 책 2권')).toBeOnTheScreen();
    expect(screen.getByLabelText('완독 1권')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '설정' }));
    expect(await screen.findByRole('header', { name: '설정' })).toBeOnTheScreen();
});

test('FR-10 S-80 설정은 제목 오른쪽 아이콘 버튼(44dp 이상, 역할·라벨 "설정")으로 열고 글자 버튼은 없어요', async () => {
    await renderRouter(routes, { initialUrl: '/my' });
    await screen.findByText('지금까지');
    const settings = screen.getByRole('button', { name: '설정' });
    expect(settings).toBe(screen.getByTestId('my-settings'));
    expect(screen.queryByText('설정')).toBeNull();
    const style = StyleSheet.flatten(typeof settings.props.style === 'function' ? settings.props.style({ pressed: false }) : settings.props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.minWidth).toBeGreaterThanOrEqual(44);
    await fireEvent.press(settings);
    expect(await screen.findByRole('header', { name: '설정' })).toBeOnTheScreen();
    expect(screen).toHavePathname('/settings');
});

test('FR-10 S-80 닉네임과 연속 독서일은 한 카드에 있고 연속일은 한 요소로 읽으며 불꽃 아이콘은 숨겨요', async () => {
    await renderRouter(routes, { initialUrl: '/my' });
    // 닉네임 글자의 부모가 닉네임 카드다.
    const card = (await screen.findByText('책산책님')).parent!;
    const streak = within(card).getByTestId('streak');
    // 기본 기록: 오늘 5400초를 읽었다.
    expect(streak).toHaveProp('accessibilityLabel', '1일 연속 독서 중, 최고 기록 1일');
    expect(within(streak).getByText('1일 연속 독서 중')).toBeOnTheScreen();
    expect(within(streak).getByText('최고 기록 1일')).toBeOnTheScreen();
    // 연속일은 굵게(typography.heading), 최고 기록은 작은 typography.bodySmall에 보조 글자색이다.
    const best = StyleSheet.flatten(within(streak).getByTestId('streak-best').props.style);
    const title = StyleSheet.flatten(within(streak).getByText('1일 연속 독서 중').props.style);
    expect(title.fontFamily).toBe(typography.heading.fontFamily);
    expect(best).toMatchObject({ fontSize: typography.bodySmall.fontSize, fontFamily: typography.bodySmall.fontFamily, color: colors.text.muted });
    expect(best.fontSize).toBeLessThan(title.fontSize as number);
    // 불꽃은 chip 바탕 동그라미(지름 36 이상) 안에 있고 글자는 그 오른쪽이다.
    expect(StyleSheet.flatten(streak.props.style).flexDirection).toBe('row');
    const circle = StyleSheet.flatten(screen.getByTestId('streak-circle', hidden).props.style);
    expect(circle.backgroundColor).toBe(colors.surface.chip);
    expect(circle.width).toBeGreaterThanOrEqual(36);
    expect(circle.borderRadius).toBe((circle.width as number) / 2);
    const icon = screen.getByTestId('streak-icon', hidden);
    expect(icon).toHaveProp('accessibilityElementsHidden', true);
    expect(icon).toHaveProp('importantForAccessibility', 'no-hide-descendants');
});

describe('FR-10 S-80 "나의 독서" 카드 배치', () => {
    const window = Dimensions.get('window');
    const setFontScale = async (fontScale: number) => { await act(async () => { Dimensions.set({ window: { ...window, fontScale } }); }); };
    afterEach(async () => { await setFontScale(window.fontScale); });

    test('FR-10 S-80 "지금까지" 아래 총 독서시간은 큰 숫자와 "읽었어요"가 한 줄(기준선 맞춤)이고 camel 밑줄은 숫자 폭만큼이에요', async () => {
        await setFontScale(1);
        await renderRouter(routes, { initialUrl: '/my' });
        const totals = await screen.findByTestId('my-section-totals');
        const total = within(totals).getByLabelText('총 독서시간 1시간 30분');
        expect(within(total).getByText('지금까지')).toBeOnTheScreen();
        expect(within(total).getByText('읽었어요')).toBeOnTheScreen();
        expect(StyleSheet.flatten(within(total).getByText('1시간 30분').props.style)).toMatchObject(typography.stat);
        expect(StyleSheet.flatten(within(total).getByTestId('total-line').props.style)).toMatchObject({ flexDirection: 'row', alignItems: 'baseline' });
        // 숫자와 "읽었어요"는 같은 줄이고, 밑줄은 그 줄 밖 아래에서 숫자 글자 폭(onLayout)만큼이다.
        const line = within(total).getByTestId('total-line');
        expect(within(line).getByText('1시간 30분')).toBe(within(total).getByTestId('total-value'));
        expect(within(line).getByText('읽었어요')).toBeOnTheScreen();
        expect(within(line).queryByTestId('total-underline', hidden)).toBeNull();
        const underline = () => StyleSheet.flatten(within(total).getByTestId('total-underline', hidden).props.style);
        expect(underline()).toMatchObject({ backgroundColor: colors.brand.camel, height: 4, borderRadius: 2, width: 0 });
        await fireEvent(within(total).getByTestId('total-value'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 132, height: 42 } } });
        expect(underline().width).toBe(132);
        // 안쪽 베이지 칸과 세로 구분선 3칸 모양은 없다.
        expect(screen.queryAllByTestId('summary-divider', hidden)).toHaveLength(0);
    });

    test('FR-10 S-80 읽은 책·완독은 가로로 나란한 sandSoft 타일 2개이고 각각 한 요소로 읽어요', async () => {
        await setFontScale(1);
        await renderRouter(routes, { initialUrl: '/my' });
        const tiles = await screen.findByTestId('summary-tiles');
        expect(StyleSheet.flatten(tiles.props.style).flexDirection).toBe('row');
        const items = within(tiles).getAllByTestId('summary-tile');
        expect(items.map(item => item.props.accessibilityLabel)).toEqual(['읽은 책 1권', '완독 1권']);
        const style = StyleSheet.flatten(items[0].props.style);
        expect(style).toMatchObject({ backgroundColor: colors.surface.sandSoft, flexDirection: 'row' });
        expect(style.minHeight).toBeGreaterThanOrEqual(sizes.minTouch);
        expect(within(items[1]).getByText('1권')).toBeOnTheScreen();
    });

    test('FR-10 S-80 글자를 크게 하면 "읽었어요"가 다음 줄로 가고 타일은 세로로 쌓여요', async () => {
        await setFontScale(2);
        await renderRouter(routes, { initialUrl: '/my' });
        const tiles = await screen.findByTestId('summary-tiles');
        expect(StyleSheet.flatten(tiles.props.style).flexDirection).not.toBe('row');
        // "읽었어요"는 숫자 줄 밖 밑줄 아래로 내려가고 밑줄은 숫자 글자 폭을 그대로 따른다.
        expect(within(screen.getByTestId('total-line')).queryByText('읽었어요')).toBeNull();
        expect(screen.getByText('읽었어요')).toBeOnTheScreen();
        await fireEvent(screen.getByTestId('total-value'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 210, height: 84 } } });
        expect(StyleSheet.flatten(screen.getByTestId('total-underline', hidden).props.style).width).toBe(210);
        expect(within(tiles).getAllByTestId('summary-tile').map(item => StyleSheet.flatten(item.props.style).flex)).toEqual([undefined, undefined]);
    });
});

test('FR-10 S-80 "나의 독서"·"전체 장르별"은 header 역할이고 지금까지 기록과 장르 그래프가 한 카드 안에 있어요', async () => {
    await renderRouter(routes, { initialUrl: '/my' });
    const reading = await screen.findByTestId('my-reading');
    expect(within(reading).getByRole('header', { name: '나의 독서' })).toBeOnTheScreen();
    expect(within(reading).getByText('지금까지')).toBeOnTheScreen();
    expect(within(reading).getByRole('header', { name: '전체 장르별' })).toBeOnTheScreen();
    expect(within(reading).getByTestId('my-reading-divider', hidden)).toBeOnTheScreen();
    expect(within(within(reading).getByTestId('my-section-totals')).getByLabelText('총 독서시간 1시간 30분')).toBeOnTheScreen();
    expect(within(within(reading).getByTestId('my-section-genres')).getByLabelText('소설/시, 1권')).toBeOnTheScreen();
});

test('FR-10 S-80 "이번 달 독서" 카드와 "전송 대기"·"동기화 상태"는 보이지 않고 동기화 문제가 없으면 경고 카드도 없어요', async () => {
    // 삭제 전송 대기를 포함해 대기 기록(책·세션·문장 tombstone)이 있어도 대기 건수는 표시하지 않는다.
    repository.quotes.save({ id: quoteId, bookId, text: '문장', page: null, memo: null });
    repository.quotes.softDelete(quoteId);
    await renderRouter(routes, { initialUrl: '/my' });
    await screen.findByText('지금까지');
    expect(screen.queryByText('이번 달 독서')).toBeNull();
    expect(screen.queryByText(/전송 대기/)).toBeNull();
    expect(screen.queryByText('동기화 상태')).toBeNull();
    expect(screen.queryByTestId('sync-issues')).toBeNull();
    expect(screen.queryByText('240쪽')).toBeNull();
});

test('FR-10 NFR-04 S-80 감상 충돌이 있으면 경고 카드와 충돌 확인 버튼을 보여 주고 감상 목록을 열어요', async () => {
    repository.reviews.save({ id: reviewId, bookId, oneLine: null, body: '충돌한 독후감', visibility: 'PRIVATE', publishedAt: null });
    repository.reviews.markConflict(reviewId);
    await renderRouter(routes, { initialUrl: '/my' });
    const card = await screen.findByTestId('sync-issues');
    expect(within(card).getByRole('header', { name: '동기화를 확인해 주세요' })).toBeOnTheScreen();
    await fireEvent.press(within(card).getByRole('button', { name: '데미안 · 감상 충돌 확인' }));
    expect(await screen.findByText('감상 목록')).toBeOnTheScreen();
    expect(screen).toHavePathname(`/book/${bookId}/review`);
});

test('NFR-04 S-80 전송 상태 알림으로 다시 읽어 거절이 해결되면 경고 카드를 숨기고 새 기록도 반영해요', async () => {
    const row = repository.books.get(bookId)!;
    repository.syncRejections.save({ key: `book:${bookId}`, kind: 'book', recordId: bookId, bookId,
        localVersion: row.localVersion, message: '저장된 기록의 입력을 확인해 주세요.' });
    await renderRouter(routes, { initialUrl: '/my' });
    expect(await screen.findByTestId('sync-issues')).toBeOnTheScreen();
    await act(async () => {
        repository.syncRejections.clear(`book:${bookId}`);
        jest.mocked(subscribeSyncState).mock.calls.forEach(([listener]) => listener());
    });
    expect(screen.queryByTestId('sync-issues')).toBeNull();
    await act(async () => { addBook(essayId, '산책', '에세이'); addSession(essayId, Date.now() - 3600000, 600); });
    expect(screen.getByLabelText('읽은 책 2권')).toBeOnTheScreen();
    expect(screen.getByLabelText('총 독서시간 1시간 40분')).toBeOnTheScreen();
});

describe('FR-10 S-80 연속 독서일과 장르별 막대', () => {
    const today = Date.parse('2026-11-26T12:00:00+09:00');
    const day = (date: string) => Date.parse(`${date}T12:00:00+09:00`);
    beforeEach(() => {
        // 기본 기록(현재 시각의 세션)을 지우고 정해 둔 날짜의 기록만 남긴다. 오늘은 2026-11-26(KST)이다.
        repository.sessions.softDelete(sessionId);
        jest.spyOn(Date, 'now').mockReturnValue(today);
    });

    test('FR-10 S-80 11월 24·25일에 기록이 있고 오늘(26일) 기록이 없으면 "2일 연속"으로 표시돼요', async () => {
        addSession(bookId, day('2026-11-24'), 600);
        addSession(bookId, day('2026-11-25'), 600);
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await screen.findByText('2일 연속 독서 중')).toBeOnTheScreen();
        expect(screen.getByTestId('streak')).toHaveProp('accessibilityLabel', '2일 연속 독서 중, 최고 기록 2일');
    });

    test('FR-10 S-80 11월 24일에만 기록이 있으면 연속 0일과 최고 기록만 보여 주고 "오늘 읽으면 1일째예요." 안내는 없어요', async () => {
        addSession(bookId, day('2026-11-24'), 600);
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await screen.findByText('연속 독서 0일')).toBeOnTheScreen();
        expect(screen.getByText('최고 기록 1일')).toBeOnTheScreen();
        expect(screen.queryByText(/오늘 읽으면/)).toBeNull();
        expect(screen.getByTestId('streak')).toHaveProp('accessibilityLabel', '연속 독서 0일, 최고 기록 1일');
    });

    test('FR-10 S-80 최고 연속 기록은 전체 기간 중 가장 긴 연속 일수예요', async () => {
        ['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03', '2026-11-25', '2026-11-26']
            .forEach(date => addSession(bookId, day(date), 600));
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await screen.findByText('2일 연속 독서 중')).toBeOnTheScreen();
        expect(screen.getByText('최고 기록 5일')).toBeOnTheScreen();
        expect(screen.getByTestId('streak')).toHaveProp('accessibilityLabel', '2일 연속 독서 중, 최고 기록 5일');
    });

    test('FR-10 S-80 소설 3권, 에세이 1권이면 캘린더와 같은 공통 장르 그래프 막대 하나를 3:1로 나누고 막대는 보조 기술에서 숨겨요', async () => {
        // 데미안(소설/시)과 소설 2권, 에세이 1권. 같은 책을 두 번 읽어도 1권으로 센다.
        addBook(novelIds[0], '소설 둘', '소설/시');
        addBook(novelIds[1], '소설 셋', '소설/시');
        addBook(essayId, '산책', '에세이');
        [bookId, bookId, novelIds[0], novelIds[1], essayId].forEach((id, index) => addSession(id, day(`2026-11-1${index}`), 600));
        await renderRouter(routes, { initialUrl: '/my' });
        const rows = await screen.findAllByTestId('genre-legend-item');
        expect(rows.map(row => row.props.accessibilityLabel)).toEqual(['소설/시, 3권', '에세이, 1권']);
        // "지금까지"와 "전체 장르별"은 같은 "나의 독서" 카드 안의 서로 다른 묶음이다.
        const reading = screen.getByTestId('my-reading');
        const totals = within(reading).getByTestId('my-section-totals');
        const genres = within(reading).getByTestId('my-section-genres');
        expect(totals).not.toBe(genres);
        expect(within(totals).getByText('지금까지')).toBeOnTheScreen();
        expect(within(totals).queryByTestId('genre-legend-item')).toBeNull();
        expect(within(genres).getByRole('header', { name: '전체 장르별' })).toBeOnTheScreen();
        expect(within(genres).getByTestId('genre-chart')).toBeOnTheScreen();
        expect(within(rows[0]).getByText('3권')).toBeOnTheScreen();
        expect(within(rows[1]).getByText('1권')).toBeOnTheScreen();
        const segments = screen.getAllByTestId('genre-segment', hidden);
        expect(segments.map(segment => StyleSheet.flatten(segment.props.style).flexGrow)).toEqual([3, 1]);
        expect(screen.getAllByTestId('genre-bar', hidden)).toHaveLength(1);
        const bar = screen.getByTestId('genre-bar', hidden);
        expect(bar).toHaveProp('accessibilityElementsHidden', true);
        expect(bar).toHaveProp('importantForAccessibility', 'no-hide-descendants');
        expect(screen.queryAllByTestId('genre-bar')).toHaveLength(0);
    });

    test('FR-10 S-80 기록이 하나도 없으면 숫자 0과 "아직 독서 기록이 없어요." 안내를 보여 주고 막대가 없어요', async () => {
        repository.books.softDelete(bookId);
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await screen.findByText('아직 독서 기록이 없어요.')).toBeOnTheScreen();
        expect(screen.getByLabelText('총 독서시간 0분')).toBeOnTheScreen();
        expect(screen.getByLabelText('읽은 책 0권')).toBeOnTheScreen();
        expect(screen.getByLabelText('완독 0권')).toBeOnTheScreen();
        expect(screen.queryAllByTestId('genre-legend-item', hidden)).toHaveLength(0);
        expect(screen.queryByRole('header', { name: '전체 장르별' })).toBeNull();
        // 빈 상태에서도 "나의 독서" 카드 안에 "지금까지" 칸과 안내가 있고 장르별 칸은 없다.
        const reading = screen.getByTestId('my-reading');
        expect(within(reading).getByTestId('my-section-totals')).toBeOnTheScreen();
        expect(within(reading).getByText('아직 독서 기록이 없어요.')).toBeOnTheScreen();
        expect(screen.queryByTestId('my-section-genres')).toBeNull();
        expect(screen.getByTestId('streak')).toHaveProp('accessibilityLabel', '연속 독서 0일, 최고 기록 0일');
    });
});

test('FR-08 S-81 S-51 S-53 기본 공개 범위가 재진입 후 유지되고 감상이 없는 책의 새 감상에 적용돼요', async () => {
    const first = await renderRouter(routes, { initialUrl: '/settings' });
    expect(await screen.findByRole('button', { name: '나만 보기' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: '공개' }));
    expect(reviewPreferences.load('reader')).toBe('PUBLIC');
    expect(reviewPreferences.load('other-reader')).toBe('PRIVATE');
    await first.unmount();
    await renderRouter(routes, { initialUrl: '/settings' });
    expect(await screen.findByRole('button', { name: '공개' })).toBeSelected();
    for (const [route, label] of [['one-line', '한줄평'], ['report', '독후감']] as const) {
        await act(async () => router.push(`/book/${bookId}/review/${route}`));
        expect(await screen.findByText(/^공개로 저장돼요 · 책 상세에서 바꿀 수 있어요$/)).toBeOnTheScreen();
        await fireEvent.changeText(screen.getByLabelText(label), '설정한 공개 범위로 저장해요.');
        await fireEvent.press(screen.getByRole('button', { name: `${label} 저장` }));
        await screen.findByText('감상 목록');
    }
    expect(repository.reviews.list()).toEqual([
        expect.objectContaining({ visibility: 'PUBLIC', syncPending: true }), expect.objectContaining({ visibility: 'PUBLIC', syncPending: true })]);
});

test('FR-08 S-81 공개 범위 저장 실패는 기존 선택과 기존 감상을 유지해요', async () => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await screen.findByRole('button', { name: '나만 보기' });
    jest.mocked(Storage.setItemSync).mockImplementationOnce(() => { throw new Error('disk full'); });
    await fireEvent.press(screen.getByRole('button', { name: '공개' }));
    expect(screen.getByRole('button', { name: '나만 보기' })).toBeSelected();
    expect(screen.getByRole('button', { name: '공개' })).not.toBeSelected();
    expect(screen.getByRole('alert')).toHaveTextContent(/기본 공개 범위를 저장하지 못했어요\./);
    expect(reviewPreferences.load('reader')).toBe('PRIVATE');
});

/** #134 FR-15 S-81: 알림창 버튼을 누른다. */
type AlertSpy = jest.SpyInstance<void, Parameters<typeof Alert.alert>>;
const pressAlertButton = async (alert: AlertSpy, text: string) => {
    const buttons = alert.mock.calls[alert.mock.calls.length - 1][2];
    await act(async () => { buttons?.find(button => button.text === text)?.onPress?.(); });
};

test.each([
    [false, '랭킹에 참여할까요?', '이번 주 타이머 독서 시간·순위와 닉네임이 다른 사용자에게 보여요. 언제든 끌 수 있어요.', '참여하기'],
    [true, '랭킹 참여를 그만할까요?', '랭킹에서 내 이름이 빠져요. 저장한 독서 기록은 그대로예요. 다시 켜면 다시 보여요.', '그만하기'],
])('FR-15 S-81 참여 상태=%s 스위치는 다른 화면으로 가지 않고 확인 알림창으로 묻고 확인하면 저장해요', async (participating, title, message, confirm) => {
    const alert = jest.spyOn(Alert, 'alert');
    account.rankingOptIn = participating;
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(participating);
    await fireEvent(rankingSwitch(), 'valueChange', !participating);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    expect(alert).toHaveBeenCalledWith(title, message, [expect.objectContaining({ text: '취소', style: 'cancel' }), expect.objectContaining({ text: confirm })]);
    expect(screen).toHavePathname('/settings');
    expect(patchMe).not.toHaveBeenCalled();
    await pressAlertButton(alert, confirm);
    await waitForParticipation(!participating);
    expect(screen).toHavePathname('/settings');
    expect(patchMe).toHaveBeenCalledTimes(1);
    expect(patchMe).toHaveBeenCalledWith({ rankingOptIn: !participating });
});

test.each([false, true])('FR-15 S-81 참여 상태=%s 알림창에서 [취소]하면 요청하지 않고 스위치는 그대로예요', async participating => {
    const alert = jest.spyOn(Alert, 'alert');
    account.rankingOptIn = participating;
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(participating);
    await fireEvent(rankingSwitch(), 'valueChange', !participating);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    await pressAlertButton(alert, '취소');
    await waitForParticipation(participating);
    expect(patchMe).not.toHaveBeenCalled();
});

test('FR-15 S-81 참여 저장이 실패하면 스위치는 원래대로이고 안내를 보여 주며 다시 시도할 수 있어요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    jest.mocked(patchMe).mockRejectedValueOnce(new ApiError('http', 'INTERNAL_ERROR', '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.', 500));
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(false);
    await fireEvent(rankingSwitch(), 'valueChange', true);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    await pressAlertButton(alert, '참여하기');
    expect(await screen.findByText('요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeOnTheScreen();
    await waitForParticipation(false);
    await fireEvent(rankingSwitch(), 'valueChange', true);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(2));
    // 새로 시도하면 이전 오류 안내는 지운다.
    expect(screen.queryByText('요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeNull();
    await pressAlertButton(alert, '참여하기');
    await waitForParticipation(true);
    expect(patchMe).toHaveBeenCalledTimes(2);
});

test('FR-15 S-81 참여 저장 중에는 스위치가 비활성이라 다시 눌러도 알림창과 요청이 늘지 않아요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    let resolve: (value: typeof account) => void = () => {};
    jest.mocked(patchMe).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(false);
    await fireEvent(rankingSwitch(), 'valueChange', true);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    await pressAlertButton(alert, '참여하기');
    await waitFor(() => expect(rankingSwitch().props.accessibilityState).toEqual({ checked: false, disabled: true }));
    expect(rankingSwitch()).toBeDisabled();
    await fireEvent(rankingSwitch(), 'valueChange', true);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(patchMe).toHaveBeenCalledTimes(1);
    await act(async () => { resolve({ ...account, rankingOptIn: true }); });
    await waitForParticipation(true);
});

test('FR-15 S-81 NFR-06 알림창에서 확인한 뒤 연결이 끊겼으면 요청하지 않고 오프라인 안내를 보여 줘요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(false);
    await fireEvent(rankingSwitch(), 'valueChange', true);
    await waitFor(() => expect(alert).toHaveBeenCalledTimes(1));
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
    await pressAlertButton(alert, '참여하기');
    expect(await screen.findByText(offlineMessage)).toBeOnTheScreen();
    await waitForParticipation(false);
    expect(patchMe).not.toHaveBeenCalled();
});

test.each(['consent', 'withdraw'])('FR-15 S-74 S-75 AOS#126 %s에서 설정으로 돌아가면 참여를 변경하지 않아요', async route => {
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(false);
    await act(async () => router.push(`/ranking/${route}`));
    await fireEvent.press(await screen.findByRole('button', { name: '설정으로 돌아가기' }));
    await waitForParticipation(false);
    expect(screen).toHavePathname('/settings');
    expect(patchMe).not.toHaveBeenCalled();
});

test('NFR-06 S-81 오프라인 스위치는 1초 안에 안내하고 알림창·참여 요청·화면 이동을 막아요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: '/settings' });
    await waitForParticipation(false);
    jest.mocked(NetInfo.fetch).mockImplementation(() => new Promise(() => {}));
    await fireEvent(rankingSwitch(), 'valueChange', true);
    expect(await screen.findByText(offlineMessage, {}, { timeout: 900 })).toBeOnTheScreen();
    expect(screen).toHavePathname('/settings');
    expect(alert).not.toHaveBeenCalled();
    expect(patchMe).not.toHaveBeenCalled();
});

test('NFR-04 NFR-06 S-80 오프라인 재진입도 저장한 닉네임과 로컬 통계를 보여 줘요', async () => {
    const first = await renderRouter(routes, { initialUrl: '/my' });
    await screen.findByText('책산책님');
    await first.unmount();
    jest.mocked(me).mockClear();
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
    jest.mocked(likedBooks).mockClear();
    await renderRouter(routes, { initialUrl: '/my' });
    // #132: 계정 칸과 "좋아요한 감상" 칸이 각각 오프라인 안내를 보여 준다.
    await waitFor(() => expect(screen.getAllByText(offlineMessage)).toHaveLength(2));
    expect(likedBooks).not.toHaveBeenCalled();
    expect(screen.getByText('책산책님')).toBeOnTheScreen();
    expect(screen.getByLabelText('총 독서시간 1시간 30분')).toBeOnTheScreen();
    expect(me).not.toHaveBeenCalled();
});

test('NFR-07 NFR-08 S-81 권한 조회만 하고 시스템 설정에서 돌아오면 상태를 갱신해요', async () => {
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await renderRouter(routes, { initialUrl: '/settings' });
    expect(await screen.findByLabelText('카메라 허용 안 됨')).toBeOnTheScreen();
    expect(screen.getByLabelText('알림 아직 묻지 않음')).toBeOnTheScreen();
    expect(Camera.requestCameraPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: '시스템 설정에서 권한 바꾸기' }));
    expect(openSettings).toHaveBeenCalledTimes(1);
    jest.mocked(Camera.getCameraPermissionsAsync).mockResolvedValue({ status: 'granted' } as Awaited<ReturnType<typeof Camera.getCameraPermissionsAsync>>);
    await act(async () => { activeCallbacks.forEach(callback => callback('active')); });
    expect(await screen.findByLabelText('카메라 허용됨')).toBeOnTheScreen();
});

test('FR-10 S-81 로그아웃 취소는 설정을 유지하고 확인하면 기록을 보존하며 인증 화면을 열어요', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await renderRouter(routes, { initialUrl: '/settings' });
    await screen.findByRole('button', { name: '나만 보기' });
    await fireEvent.press(screen.getByRole('button', { name: '로그아웃' }));
    expect(stored.has('dokpamine.accessToken')).toBe(true);
    await act(async () => { alert.mock.calls[0][2]?.find(button => button.text === '취소')?.onPress?.(); });
    expect(screen).toHavePathname('/settings');
    await fireEvent.press(screen.getByRole('button', { name: '로그아웃' }));
    await act(async () => { alert.mock.calls[1][2]?.find(button => button.text === '로그아웃')?.onPress?.(); });
    expect(await screen.findByText('로그인 화면')).toBeOnTheScreen();
    expect(stored.has('dokpamine.accessToken')).toBe(false);
    expect(stored.has('dokpamine.authSession')).toBe(false);
    expect(repository.sessions.list()).toHaveLength(1);
    expect(repository.sessions.list()[0].syncPending).toBe(true);
});

test('NFR-04 S-80 저장소 오류는 재시도 후 로컬 요약을 표시해요', async () => {
    jest.spyOn(repository.books, 'list').mockImplementationOnce(() => { throw new Error('read failed'); });
    await renderRouter(routes, { initialUrl: '/my' });
    await screen.findByRole('alert');
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(await screen.findByLabelText('총 독서시간 1시간 30분')).toBeOnTheScreen();
});

describe('#132 FR-09 S-80 좋아요한 감상 미리보기', () => {
    const at = '2026-11-25T10:00:00Z';
    const person = (nickname: string, likedCount: number): LikedPerson =>
        ({ authorId: `author-${nickname}`, nickname, userBookId: `ub-${nickname}`, likedCount, lastLikedAt: at, mine: false });
    const prince: LikedBookGroup = { bookKey: 'isbn:prince', isbn: null, bookTitle: '어린 왕자', bookAuthor: '생텍쥐페리', coverUrl: null,
        lastLikedAt: at, people: [person('하늘님', 2), person('별님', 1)] };
    const section = () => screen.getByTestId('my-section-liked');
    const pressStyle = (node: ReturnType<typeof screen.getByTestId>) => StyleSheet.flatten(
        typeof node.props.style === 'function' ? node.props.style({ pressed: false }) : node.props.style);

    test('FR-09 S-80 어린 왕자에 하늘님(2개)과 별님(1개)에게 좋아요했으면 #148 카드에 "어린 왕자"와 그 아래 "하늘님 외 1명"이 보이고 줄을 누르면 전체 목록이 열려요', async () => {
        jest.mocked(likedBooks).mockResolvedValue({ items: [prince], nextCursor: null });
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await screen.findByText('하늘님 외 1명')).toBeOnTheScreen();
        expect(within(screen.getByTestId('my-liked-row')).getByText('어린 왕자')).toBeOnTheScreen();
        expect(likedBooks).toHaveBeenCalledWith({ size: 3 }, expect.anything());
        // "나의 독서" 카드 밖 섹션이고 제목은 header 역할이다.
        expect(within(screen.getByTestId('my-reading')).queryByTestId('my-section-liked')).toBeNull();
        expect(within(section()).getByRole('header', { name: '좋아요한 감상' })).toBeOnTheScreen();
        const row = within(section()).getByRole('button', { name: '어린 왕자, 하늘님 외 1명, 좋아요 3개, 좋아요한 감상 전체 보기' });
        expect(pressStyle(row).minHeight).toBeGreaterThanOrEqual(44);
        await fireEvent.press(row);
        expect(await screen.findByText('좋아요한 감상 목록 화면')).toBeOnTheScreen();
        expect(screen).toHavePathname('/liked-reviews');
    });

    test('FR-09 S-80 줄은 흰 카드 안에서 얇은 구분선으로 나뉘고 표지 40×56(테두리)·제목 1줄(medium)·닉네임(muted)·채운 하트(state.error)와 개수가 있어요', async () => {
        const star: LikedBookGroup = { ...prince, bookKey: 'isbn:star', bookTitle: '별을 쫓는 아이', people: [person('달님', 1)] };
        jest.mocked(likedBooks).mockResolvedValue({ items: [prince, star], nextCursor: null });
        await renderRouter(routes, { initialUrl: '/my' });
        const rows = await within(await screen.findByTestId('my-liked-card')).findAllByTestId('my-liked-row');
        expect(rows).toHaveLength(2);
        expect(within(section()).getAllByTestId('my-liked-divider', hidden)).toHaveLength(1);
        expect(StyleSheet.flatten(screen.getByTestId('my-liked-card').props.style)).toMatchObject({ backgroundColor: colors.surface.card });
        expect(pressStyle(rows[0])).toMatchObject({ paddingHorizontal: spacing.md, flexDirection: 'row' });
        const title = within(rows[0]).getByText('어린 왕자');
        expect(title).toHaveProp('numberOfLines', 1);
        expect(StyleSheet.flatten(title.props.style).fontFamily).toBe(typography.titleSmall.fontFamily);
        expect(StyleSheet.flatten(within(rows[0]).getByText('하늘님 외 1명').props.style).color).toBe(colors.text.muted);
        const cover = StyleSheet.flatten(within(rows[0]).getByTestId('liked-cover-default', hidden).props.style);
        expect(cover).toMatchObject({ width: 40, height: 56, borderWidth: 1, borderColor: colors.line.border });
        expect(StyleSheet.flatten(within(rows[0]).getByTestId('my-liked-count-icon', hidden).props.style)).toMatchObject({ color: colors.state.error });
        expect(within(rows[0]).getByText('3', hidden)).toBeOnTheScreen();
        expect(within(rows[1]).getByText('1', hidden)).toBeOnTheScreen();
    });

    test('FR-09 S-80 제목 오른쪽 "전체 보기"는 버튼 역할·라벨과 44dp 이상이고 누르면 전체 목록이 열려요', async () => {
        jest.mocked(likedBooks).mockResolvedValue({ items: [prince], nextCursor: null });
        await renderRouter(routes, { initialUrl: '/my' });
        const seeAll = await screen.findByRole('button', { name: '좋아요한 감상 전체 보기' });
        expect(within(seeAll).getByText('전체 보기')).toBeOnTheScreen();
        const style = pressStyle(seeAll);
        expect(style.minHeight).toBeGreaterThanOrEqual(44);
        expect(style.minWidth).toBeGreaterThanOrEqual(44);
        await fireEvent.press(seeAll);
        expect(await screen.findByText('좋아요한 감상 목록 화면')).toBeOnTheScreen();
    });

    test('FR-09 S-80 한 명에게만 좋아요했으면 "외 N명" 없이 보여 줘요', async () => {
        jest.mocked(likedBooks).mockResolvedValue({ items: [{ ...prince, people: [person('하늘님', 2)] }], nextCursor: null });
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await screen.findByText('하늘님')).toBeOnTheScreen();
        expect(screen.queryByText(/외 \d+명/)).toBeNull();
    });

    test('FR-09 S-80 좋아요한 감상이 없으면 "아직 좋아요한 감상이 없어요."만 보이고 "전체 보기"는 없어요', async () => {
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await within(await screen.findByTestId('my-section-liked')).findByText('아직 좋아요한 감상이 없어요.')).toBeOnTheScreen();
        expect(screen.queryByRole('button', { name: '좋아요한 감상 전체 보기' })).toBeNull();
        expect(screen.queryByText('전체 보기')).toBeNull();
    });

    test('FR-09 S-80 NFR-06 오프라인이면 요청하지 않고 1초 안에 미리보기 칸에 오프라인 안내를 보여 줘요', async () => {
        await renderRouter(routes, { initialUrl: '/my' });
        await screen.findByText('아직 좋아요한 감상이 없어요.');
        await fireEvent.press(screen.getByRole('button', { name: '설정' }));
        await screen.findByRole('header', { name: '설정' });
        jest.mocked(likedBooks).mockClear();
        // 연결 상태 조회가 멈춰도 500ms 뒤 오프라인으로 본다.
        jest.mocked(NetInfo.fetch).mockImplementation(() => new Promise(() => {}));
        await fireEvent.press(screen.getByRole('button', { name: '뒤로 가기' }));
        await screen.findByTestId('my-section-liked');
        expect(await within(section()).findByText(offlineMessage, {}, { timeout: 900 })).toBeOnTheScreen();
        expect(likedBooks).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: '좋아요한 감상 전체 보기' })).toBeNull();
    });

    test('FR-09 S-80 미리보기 오류는 서버 안내와 다시 시도를 보여 주고 다시 시도하면 목록을 받아요', async () => {
        jest.mocked(likedBooks).mockRejectedValueOnce(new ApiError('http', 'INTERNAL_ERROR', '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.', 500))
            .mockResolvedValueOnce({ items: [prince], nextCursor: null });
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await within(await screen.findByTestId('my-section-liked')).findByText('요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.')).toBeOnTheScreen();
        await fireEvent.press(within(section()).getByRole('button', { name: '다시 시도해 주세요' }));
        expect(await screen.findByText('하늘님 외 1명')).toBeOnTheScreen();
    });

    test('FR-09 S-80 미리보기가 400이면 서버 문구 대신 고정 안내를 보여 주고 처음부터 다시 불러와요', async () => {
        jest.mocked(likedBooks).mockRejectedValueOnce(new ApiError('http', 'BAD_REQUEST', '요청 값의 형식을 확인해 주세요.', 400))
            .mockResolvedValueOnce({ items: [prince], nextCursor: null });
        await renderRouter(routes, { initialUrl: '/my' });
        expect(await within(await screen.findByTestId('my-section-liked')).findByText('목록을 불러오지 못했어요. 처음부터 다시 불러와 주세요.')).toBeOnTheScreen();
        expect(screen.queryByText(/요청 값의 형식/)).toBeNull();
        expect(screen.queryByRole('button', { name: '좋아요한 감상 전체 보기' })).toBeNull();
        await fireEvent.press(within(section()).getByRole('button', { name: '처음부터 다시 불러오기' }));
        expect(await screen.findByText('하늘님 외 1명')).toBeOnTheScreen();
        expect(likedBooks).toHaveBeenLastCalledWith({ size: 3 }, expect.anything());
    });

    test('FR-09 S-80 마이 탭에 다시 들어오면 좋아요한 감상을 다시 받아요', async () => {
        await renderRouter(routes, { initialUrl: '/my' });
        await screen.findByText('아직 좋아요한 감상이 없어요.');
        expect(likedBooks).toHaveBeenCalledTimes(1);
        jest.mocked(likedBooks).mockResolvedValue({ items: [prince], nextCursor: null });
        await fireEvent.press(screen.getByRole('button', { name: '설정' }));
        await fireEvent.press(await screen.findByRole('button', { name: '뒤로 가기' }));
        expect(await screen.findByText('하늘님 외 1명')).toBeOnTheScreen();
        expect(likedBooks).toHaveBeenCalledTimes(2);
    });
});

describe('#134 FR-10 S-81 설정 화면 정리와 닉네임 바꾸기', () => {
    const openEditor = async () => {
        await fireEvent.press(await screen.findByRole('button', { name: '닉네임 바꾸기' }));
        return screen.getByLabelText('새 닉네임');
    };
    const saveButton = () => screen.getByRole('button', { name: '닉네임 저장' });
    const cachedNickname = () => {
        const raw = preferences.get('my-profile:reader');
        return raw ? (JSON.parse(raw) as { nickname: string }).nickname : undefined;
    };

    test('FR-10 S-81 계정 카드에 아이디와 닉네임이 보이고 [바꾸기]를 누르면 현재 닉네임이 채워진 입력 칸과 글자 수·안내가 보여요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        expect(await screen.findByText('reader_01')).toBeOnTheScreen();
        expect(screen.getByText('책산책')).toBeOnTheScreen();
        const input = await openEditor();
        expect(input.props.value).toBe('책산책');
        expect(screen.getByText('3/15')).toBeOnTheScreen();
        expect(screen.getByLabelText('3자 입력, 최대 15자')).toBeOnTheScreen();
        expect(screen.getByText('1~15자로 입력해 주세요')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: '닉네임 바꾸기 취소' })).toBeOnTheScreen();
        expect(saveButton()).toBeEnabled();
        expect(screen.queryByRole('button', { name: '닉네임 바꾸기' })).toBeNull();
    });

    test('FR-10 S-81 S-80 닉네임을 "책벌레"로 바꾸고 저장하면 설정과 마이에 "책벌레"가 보이고 프로필 캐시도 바로 바뀌어요', async () => {
        await renderRouter(routes, { initialUrl: '/my' });
        await screen.findByText('책산책님');
        await fireEvent.press(screen.getByRole('button', { name: '설정' }));
        await fireEvent.changeText(await openEditor(), '  책벌레 ');
        await fireEvent.press(saveButton());
        expect(await screen.findByText('책벌레')).toBeOnTheScreen();
        expect(patchMe).toHaveBeenCalledWith({ nickname: '책벌레' });
        expect(screen.queryByLabelText('새 닉네임')).toBeNull();
        expect(cachedNickname()).toBe('책벌레');
        // 마이로 돌아갈 때 서버를 다시 조회하지 못해도 캐시의 새 닉네임을 보여 준다.
        jest.mocked(me).mockClear();
        jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
        await fireEvent.press(screen.getByRole('button', { name: '뒤로 가기' }));
        expect(await screen.findByText('책벌레님')).toBeOnTheScreen();
        expect(screen).toHavePathname('/my');
        expect(me).not.toHaveBeenCalled();
    });

    test.each([['공백만', ' 　 ', '0/15'], ['16자', '가'.repeat(16), '16/15']])('FR-10 S-81 %s 입력하면 저장 버튼이 눌리지 않아요', async (_case, value, counter) => {
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), value);
        expect(screen.getByText(counter)).toBeOnTheScreen();
        expect(saveButton()).toBeDisabled();
        await fireEvent.press(saveButton());
        expect(patchMe).not.toHaveBeenCalled();
        expect(screen.getByLabelText('새 닉네임')).toBeOnTheScreen();
    });

    test('FR-10 S-81 앞뒤 공백을 지우면 같은 닉네임이라 저장하지 않고 입력 칸을 닫아요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), ' 책산책 ');
        await fireEvent.press(saveButton());
        expect(screen.queryByLabelText('새 닉네임')).toBeNull();
        expect(patchMe).not.toHaveBeenCalled();
        expect(screen.getByText('책산책')).toBeOnTheScreen();
    });

    test('FR-10 S-81 [취소]를 누르면 저장하지 않고 원래 닉네임을 보여 줘요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), '책벌레');
        await fireEvent.press(screen.getByRole('button', { name: '닉네임 바꾸기 취소' }));
        expect(screen.queryByLabelText('새 닉네임')).toBeNull();
        expect(screen.getByText('책산책')).toBeOnTheScreen();
        expect(patchMe).not.toHaveBeenCalled();
    });

    test('FR-10 S-81 NFR-06 오프라인에서 저장을 누르면 요청하지 않고 1초 안에 연결 안내가 보여요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), '책벌레');
        // 연결 상태 조회가 멈춰도 500ms 뒤 오프라인으로 본다.
        jest.mocked(NetInfo.fetch).mockImplementation(() => new Promise(() => {}));
        await fireEvent.press(saveButton());
        expect(await screen.findByText('인터넷에 연결되면 바꿀 수 있어요.', {}, { timeout: 900 })).toBeOnTheScreen();
        expect(patchMe).not.toHaveBeenCalled();
        expect(screen.getByLabelText('새 닉네임').props.value).toBe('책벌레');
    });

    test('FR-10 S-81 서버가 400을 주면 입력한 글자가 그대로 남고 칸 바로 아래에 서버가 준 이유가 보여요', async () => {
        jest.mocked(patchMe).mockRejectedValueOnce(new ApiError('http', 'VALIDATION_FAILED', '닉네임을 1~15자로 입력해 주세요.', 400));
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), '책벌레');
        await fireEvent.press(saveButton());
        const alert = await screen.findByRole('alert');
        expect(alert).toHaveTextContent('닉네임을 1~15자로 입력해 주세요.');
        expect(alert.props.accessibilityLiveRegion).toBe('polite');
        expect(screen.getByLabelText('새 닉네임').props.value).toBe('책벌레');
        expect(screen.getByText('책산책')).toBeOnTheScreen();
        expect(cachedNickname()).not.toBe('책벌레');
    });

    test('FR-10 S-81 400에 서버 문구가 없으면 "1~15자로 입력해 주세요"를 보여 줘요', async () => {
        jest.mocked(patchMe).mockRejectedValueOnce(new ApiError('http', 'HTTP_400', '요청을 처리하지 못했어요. 다시 시도해 주세요.', 400));
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), '책벌레');
        await fireEvent.press(saveButton());
        expect(await screen.findByRole('alert')).toHaveTextContent('1~15자로 입력해 주세요');
        expect(screen.getByLabelText('새 닉네임').props.value).toBe('책벌레');
    });

    test('FR-10 S-81 저장 중에는 저장 버튼을 여러 번 눌러도 한 번만 요청해요', async () => {
        let resolve: (value: typeof account) => void = () => {};
        jest.mocked(patchMe).mockImplementationOnce(() => new Promise(done => { resolve = done; }));
        await renderRouter(routes, { initialUrl: '/settings' });
        await fireEvent.changeText(await openEditor(), '책벌레');
        await fireEvent.press(saveButton());
        await waitFor(() => expect(patchMe).toHaveBeenCalledTimes(1));
        expect(saveButton()).toBeDisabled();
        expect(screen.getByText('저장 중이에요')).toBeOnTheScreen();
        await fireEvent.press(saveButton());
        await fireEvent(screen.getByLabelText('새 닉네임'), 'submitEditing');
        expect(patchMe).toHaveBeenCalledTimes(1);
        await act(async () => { resolve({ ...account, nickname: '책벌레' }); });
        expect(await screen.findByText('책벌레')).toBeOnTheScreen();
    });

    test('FR-10 S-81 401이면 기존 인증 처리대로 로그아웃하고 닉네임과 프로필 캐시는 바꾸지 않아요', async () => {
        // 다른 테스트에 남지 않도록 이 테스트만의 토큰으로 401을 알린다.
        const expired = 'expired-token';
        stored.set('dokpamine.accessToken', expired);
        stored.set('dokpamine.authSession', JSON.stringify({ accessToken: expired, expiresAt: '2099-01-01T00:00:00Z', userId: account.id }));
        jest.mocked(patchMe).mockImplementationOnce(async () => {
            notifyUnauthorized(expired);
            throw new ApiError('unauthorized', 'UNAUTHORIZED', '다시 로그인해 주세요.', 401);
        });
        await renderRouter(routes, { initialUrl: '/settings' });
        await screen.findByText('reader_01');
        const before = cachedNickname();
        await fireEvent.changeText(await openEditor(), '책벌레');
        await fireEvent.press(saveButton());
        expect(await screen.findByText('로그인 화면')).toBeOnTheScreen();
        // AuthProvider의 만료 처리는 로그인 세션을 지우고 재로그인을 안내한다.
        await waitFor(() => expect(stored.has('dokpamine.authSession')).toBe(false));
        expect(cachedNickname()).toBe(before);
        expect(repository.sessions.list()).toHaveLength(1);
    });

    test('FR-10 S-81 #140 맨 위 < 버튼(44dp 이상, 라벨 "뒤로 가기")으로 마이로 돌아가고 맨 아래 돌아가기 버튼은 없어요', async () => {
        await renderRouter(routes, { initialUrl: '/my' });
        await screen.findByText('책산책님');
        await fireEvent.press(screen.getByRole('button', { name: '설정' }));
        await screen.findByRole('header', { name: '설정' });
        const backs = screen.getAllByRole('button', { name: '뒤로 가기' });
        expect(backs).toHaveLength(1);
        const style = StyleSheet.flatten(typeof backs[0].props.style === 'function' ? backs[0].props.style({ pressed: false }) : backs[0].props.style);
        expect(style.minHeight).toBeGreaterThanOrEqual(44);
        expect(style.minWidth).toBeGreaterThanOrEqual(44);
        await fireEvent.press(backs[0]);
        expect(await screen.findByText('책산책님')).toBeOnTheScreen();
        expect(screen).toHavePathname('/my');
    });

    test('FR-10 S-81 카드마다 "계정"·"감상 공개"·"랭킹"·"권한" 묶음 제목이 header 역할로 있고 랭킹 카드에는 설명 문구가 없어요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        await screen.findByText('reader_01');
        for (const title of ['계정', '감상 공개', '랭킹', '권한']) expect(screen.getByRole('header', { name: title })).toBeOnTheScreen();
        expect(screen.getByText('독서왕 랭킹 참여')).toBeOnTheScreen();
        expect(screen.queryByText(/켜면 이번 주/)).toBeNull();
    });

    test('FR-10 S-81 카드는 목록형이라 아이디 줄과 닉네임 줄 사이에 line.border 구분선이 있고 줄은 44dp 이상이에요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        const idRow = (await screen.findByText('reader_01')).parent!;
        const card = idRow.parent!;
        const children = card.children.filter(child => typeof child !== 'string');
        const flat = (element: typeof idRow) => StyleSheet.flatten(element.props.style);
        expect(flat(idRow).minHeight).toBeGreaterThanOrEqual(44);
        const divider = children[children.indexOf(idRow) + 1];
        expect(typeof divider === 'string' ? undefined : flat(divider)).toMatchObject({ height: 1, backgroundColor: colors.line.border });
        expect(flat(card)).toMatchObject({ paddingVertical: spacing.xs, gap: 0 });
    });

    test('FR-08 S-81 감상 공개는 "새 감상 기본 공개" 줄 오른쪽 작은 알약 선택 버튼이고 선택 상태·44dp 이상 누름 영역·저장이 유지돼요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        const privateButton = await screen.findByRole('button', { name: '나만 보기' });
        const publicButton = screen.getByRole('button', { name: '공개' });
        expect(screen.getByText('새 감상 기본 공개')).toBeOnTheScreen();
        expect(screen.getByText('이미 쓴 감상은 바뀌지 않아요.')).toBeOnTheScreen();
        expect(screen.queryByText(/선택됨/)).toBeNull();
        expect(StyleSheet.flatten(screen.getByTestId('visibility-pill').props.style).backgroundColor).toBe(colors.surface.sandSoft);
        const flat = (element: typeof privateButton) => StyleSheet.flatten(element.props.style);
        for (const button of [privateButton, publicButton]) {
            // 보이는 높이는 작아도 hitSlop을 더한 누름 높이는 44dp 이상이다.
            const { top = 0, bottom = 0 } = button.props.hitSlop ?? {};
            expect((flat(button).minHeight as number) + top + bottom).toBeGreaterThanOrEqual(44);
            expect(flat(button).minWidth).toBeGreaterThanOrEqual(44);
            expect(flat(button).flex).toBeUndefined();
        }
        expect(privateButton).toBeSelected();
        expect(publicButton).not.toBeSelected();
        expect(flat(privateButton).backgroundColor).toBe(colors.brand.espresso);
        expect(StyleSheet.flatten(within(privateButton).getByText('나만 보기').props.style))
            .toMatchObject({ color: colors.surface.paper, fontSize: typography.caption.fontSize });
        expect(flat(publicButton).backgroundColor).toBeUndefined();
        await fireEvent.press(publicButton);
        expect(screen.getByRole('button', { name: '공개' })).toBeSelected();
        expect(screen.getByRole('button', { name: '나만 보기' })).not.toBeSelected();
        expect(reviewPreferences.load('reader')).toBe('PUBLIC');
    });

    const grantPermissions = (camera: string, notifications: string) => {
        jest.mocked(Camera.getCameraPermissionsAsync).mockResolvedValue({ status: camera } as Awaited<ReturnType<typeof Camera.getCameraPermissionsAsync>>);
        jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue({ status: notifications } as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>);
    };
    const cameraFallback = '허용하지 않아도 직접 입력할 수 있어요.';
    const notificationFallback = '허용하지 않아도 앱 안 안내를 볼 수 있어요.';
    const iconOf = (name: string) => screen.getByTestId(`permission-icon-${name}`, hidden);
    const glyph = (name: keyof typeof MaterialCommunityIcons.glyphMap) => String.fromCodePoint(Number(MaterialCommunityIcons.glyphMap[name]));

    test('FR-10 S-81 묶음 제목 "권한" 오른쪽 "시스템 설정 ›" 링크(버튼·라벨·44dp 이상)를 누르면 시스템 설정을 열어요', async () => {
        const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
        grantPermissions('granted', 'granted');
        await renderRouter(routes, { initialUrl: '/settings' });
        await screen.findByLabelText('카메라 허용됨');
        const link = screen.getByRole('button', { name: '시스템 설정에서 권한 바꾸기' });
        expect(link).toHaveTextContent('시스템 설정 ›');
        // 묶음 제목과 같은 줄에 있다.
        expect(link.parent).toBe(screen.getByRole('header', { name: '권한' }).parent);
        const style = StyleSheet.flatten(typeof link.props.style === 'function' ? link.props.style({ pressed: false }) : link.props.style);
        const { top = 0, bottom = 0 } = link.props.hitSlop ?? {};
        expect((style.minHeight as number) + top + bottom).toBeGreaterThanOrEqual(44);
        expect(style.minWidth).toBeGreaterThanOrEqual(44);
        await fireEvent.press(link);
        expect(openSettings).toHaveBeenCalledTimes(1);
    });

    test.each([['granted', 'granted'], ['denied', 'undetermined']])('FR-10 S-81 권한 상태(카메라 %s, 알림 %s)와 관계없이 큰 "시스템 설정 열기" 버튼과 카드 안 작은 링크는 없어요', async (camera, notifications) => {
        grantPermissions(camera, notifications);
        await renderRouter(routes, { initialUrl: '/settings' });
        await screen.findByRole('button', { name: '시스템 설정에서 권한 바꾸기' });
        await waitFor(() => expect(screen.queryByLabelText(/확인 중/)).toBeNull());
        expect(screen.queryByRole('button', { name: '시스템 설정 열기' })).toBeNull();
        expect(screen.queryByText('시스템 설정에서 바꾸기 ›')).toBeNull();
        expect(screen.getAllByRole('button', { name: '시스템 설정에서 권한 바꾸기' })).toHaveLength(1);
    });

    test('FR-10 S-81 허용된 권한은 check-circle-outline 아이콘과 "허용됨"(text.muted)이고 대체 안내가 없어요', async () => {
        grantPermissions('granted', 'granted');
        await renderRouter(routes, { initialUrl: '/settings' });
        const row = await screen.findByLabelText('카메라 허용됨');
        expect(screen.getByLabelText('알림 허용됨')).toBeOnTheScreen();
        expect(StyleSheet.flatten(within(row).getByText('허용됨').props.style).color).toBe(colors.text.muted);
        expect(iconOf('카메라')).toHaveProp('accessible', false);
        expect(StyleSheet.flatten(iconOf('카메라').props.style)).toMatchObject({ color: colors.text.muted, fontSize: sizes.icon * 0.6 });
        expect(iconOf('카메라')).toHaveTextContent(glyph('check-circle-outline'));
        expect(screen.queryByText(cameraFallback)).toBeNull();
        expect(screen.queryByText(notificationFallback)).toBeNull();
        expect(screen.queryByText(/사용해요\./)).toBeNull();
    });

    test('FR-10 S-81 거부된 카메라는 alert-circle-outline 아이콘과 "허용 안 됨"(state.error)이고 그 줄 아래에만 직접 입력 안내가 보여요', async () => {
        grantPermissions('denied', 'granted');
        await renderRouter(routes, { initialUrl: '/settings' });
        const row = await screen.findByLabelText('카메라 허용 안 됨');
        expect(StyleSheet.flatten(within(row).getByText('허용 안 됨').props.style).color).toBe(colors.state.error);
        expect(StyleSheet.flatten(iconOf('카메라').props.style)).toMatchObject({ color: colors.state.error, fontSize: sizes.icon * 0.6 });
        expect(iconOf('카메라')).toHaveTextContent(glyph('alert-circle-outline'));
        expect(screen.getByText(cameraFallback)).toBeOnTheScreen();
        expect(screen.queryByText(notificationFallback)).toBeNull();
    });

    test('FR-10 S-81 거부된 알림은 "허용 안 됨"이고 그 줄 아래에만 앱 안 안내가 보여요', async () => {
        grantPermissions('granted', 'denied');
        await renderRouter(routes, { initialUrl: '/settings' });
        expect(await screen.findByLabelText('알림 허용 안 됨')).toBeOnTheScreen();
        expect(screen.getByText(notificationFallback)).toBeOnTheScreen();
        expect(screen.queryByText(cameraFallback)).toBeNull();
    });

    test('FR-10 S-81 아직 요청하지 않은 권한은 아이콘과 "아직 묻지 않음"(text.muted)이고 대체 안내는 보이지 않아요', async () => {
        grantPermissions('granted', 'undetermined');
        await renderRouter(routes, { initialUrl: '/settings' });
        const row = await screen.findByLabelText('알림 아직 묻지 않음');
        expect(StyleSheet.flatten(within(row).getByText('아직 묻지 않음').props.style).color).toBe(colors.text.muted);
        expect(StyleSheet.flatten(iconOf('알림').props.style).color).toBe(colors.text.muted);
        expect(screen.queryByText(notificationFallback)).toBeNull();
    });

    test('FR-10 S-81 로그아웃은 맨 아래 오류 글자색 버튼이고 누르면 확인 대화상자가 나와요', async () => {
        const alert = jest.spyOn(Alert, 'alert');
        await renderRouter(routes, { initialUrl: '/settings' });
        await screen.findByText('reader_01');
        expect(StyleSheet.flatten(screen.getByText('로그아웃').props.style).color).toBe(colors.state.error);
        await fireEvent.press(screen.getByRole('button', { name: '로그아웃' }));
        expect(alert).toHaveBeenCalledWith('로그아웃할까요?', expect.stringContaining('전송 대기 기록'), expect.any(Array));
        expect(stored.has('dokpamine.accessToken')).toBe(true);
    });

    test('FR-10 S-81 맨 아래에 앱 버전 글자가 없어요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        await screen.findByRole('button', { name: '로그아웃' });
        expect(screen.queryByText(/앱 버전/)).toBeNull();
    });

    test('FR-10 S-81 닉네임 옆은 책 상세 편집과 같은 크기(sizes.icon * 0.75)·text.muted 펜 아이콘 버튼(역할·라벨·44×44 이상)이고 누르면 입력 칸이 열려요', async () => {
        await renderRouter(routes, { initialUrl: '/settings' });
        const pen = await screen.findByRole('button', { name: '닉네임 바꾸기' });
        expect(screen.queryByText('바꾸기')).toBeNull();
        const style = StyleSheet.flatten(typeof pen.props.style === 'function' ? pen.props.style({ pressed: false }) : pen.props.style);
        expect(style.minHeight).toBeGreaterThanOrEqual(44);
        expect(style.minWidth).toBeGreaterThanOrEqual(44);
        const icon = within(pen).getByTestId('nickname-edit-icon', hidden);
        expect(icon).toHaveProp('accessible', false);
        expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ color: colors.text.muted, fontSize: sizes.icon * 0.75 });
        await fireEvent.press(pen);
        expect(screen.getByLabelText('새 닉네임').props.value).toBe('책산책');
    });
});
