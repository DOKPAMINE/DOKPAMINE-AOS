import { preloadReactNative } from '../../__tests__/preloadReactNative';

import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';
import { StyleSheet } from 'react-native';

import CalendarScreen from '../../../app/(tabs)/calendar';
import { genreColor } from '../../components/GenreChart';
import { initializeDatabase } from '../../db/client';
import type { BookRecord, SessionRecord } from '../../db/schema';
import { colors } from '../../theme';

// 첫 render가 react-native 컴포넌트 로딩을 떠안아 시간 제한을 넘지 않도록 파일 로딩 단계에서 불러온다(#103).
preloadReactNative();

jest.mock('../../db/client', () => ({ initializeDatabase: jest.fn() }));
// #152 달 이동 버튼의 chevron 아이콘 글꼴을 테스트에서 불러오지 않는다.
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn() }));

const now = Date.parse('2026-11-24T12:00:00+09:00');
function makeBook(id: string, title: string, genre: BookRecord['genre'], extra: Partial<BookRecord> = {}): BookRecord {
    return {
        id, title, author: `${title} 작가`, genre, totalPages: 240, currentPage: 0, status: 'READING', completedAt: null,
        isbn: null, publisher: null, coverUrl: null, sideCoverUrl: null, yes24ProductUrl: null, catalogPending: false, completedCount: 0,
        createdAt: now, updatedAt: now, deleted: false, syncPending: true, localVersion: 1, ...extra,
    };
}
function session(id: string, bookId: string, day: string, seconds: number, extra: Partial<SessionRecord> = {}): SessionRecord {
    const startedAt = Date.parse(`${day}T12:00:00+09:00`);
    return { id, bookId, startedAt, endedAt: startedAt + seconds * 1000,
        activeSeconds: seconds, startPage: 0, endPage: 30, source: 'TIMER',
        createdAt: startedAt, deleted: false, syncPending: true, localVersion: 1, ...extra };
}
const repository = {
    books: { list: jest.fn<BookRecord[], []>() },
    sessions: { list: jest.fn<SessionRecord[], []>() },
    subscribe: jest.fn<() => void, [() => void]>(),
};
const prepared = () => ({ repository }) as unknown as Awaited<ReturnType<typeof initializeDatabase>>;
const routes = { '(tabs)/calendar': CalendarScreen };
const hidden = { includeHiddenElements: true };

const novel = makeBook('novel', '데미안', '소설/시', { status: 'DONE', currentPage: 240, completedCount: 1, completedAt: Date.parse('2026-11-20T21:00:00+09:00') });
const essay = makeBook('essay', '산책', '에세이');

/** 11월에 3일 동안 2권(소설 1시간, 에세이 30분)을 총 1시간 30분 읽고 소설 1권을 완독한 달 */
const novemberSessions = [
    session('n1', 'novel', '2026-11-03', 1200),
    session('n2', 'novel', '2026-11-03', 600, { startedAt: Date.parse('2026-11-03T20:00:00+09:00') }),
    session('e1', 'essay', '2026-11-10', 1800),
    session('n3', 'novel', '2026-11-20', 1800),
];

/** #152 S-62는 기록/통계 전환에서 "M월 통계"를 눌러야 보인다. */
async function renderStats(initialUrl: string) {
    await renderRouter(routes, { initialUrl });
    await fireEvent.press(screen.getByRole('tab', { name: /월 통계$/ }));
}
function statistics() {
    return within(screen.getByTestId('monthly-statistics'));
}
/** #152 공통 장르 그래프의 범례 칸(장르마다 하나) */
function genreRows() {
    return statistics().getAllByTestId('genre-legend-item');
}
function segments() {
    return statistics().getAllByTestId('genre-segment', hidden);
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    repository.books.list.mockReturnValue([novel, essay]);
    repository.sessions.list.mockReturnValue(novemberSessions);
    repository.subscribe.mockImplementation(() => jest.fn());
    jest.mocked(initializeDatabase).mockResolvedValue(prepared());
});
afterEach(() => jest.restoreAllMocks());

test('FR-06 S-62 11월에 3일 동안 2권을 1시간 30분 읽고 1권을 완독하면 요약에 1시간 30분·1권·3일·2권이 보여요', async () => {
    await renderStats('/calendar');
    const stats = statistics();
    expect(stats.getByRole('header', { name: '11월 독서 통계' })).toBeOnTheScreen();
    expect(stats.getByLabelText('총 독서시간 1시간 30분')).toHaveTextContent(/총 독서시간1시간 30분$/);
    expect(stats.getByLabelText('완독 1권')).toHaveTextContent(/1권완독$/);
    expect(stats.getByLabelText('읽은 일수 3일')).toHaveTextContent(/3일읽은 일수$/);
    expect(stats.getByLabelText('읽은 책 2권')).toHaveTextContent(/2권읽은 책$/);
});

test('FR-06 S-62 "M월 통계" 전환 버튼을 누르면 굵은 "M월 독서 통계" 제목과 총 독서시간 상자·아이콘 세 칸이 흰 카드에 보여요', async () => {
    await renderStats('/calendar');
    expect(screen.getByRole('tab', { name: '11월 통계' })).toBeSelected();
    expect(StyleSheet.flatten(screen.getByTestId('monthly-statistics').props.style))
        .toMatchObject({ backgroundColor: colors.surface.card, borderWidth: 1, borderColor: colors.line.border, borderRadius: 18 });
    expect(StyleSheet.flatten(statistics().getByRole('header', { name: '11월 독서 통계' }).props.style))
        .toMatchObject({ fontSize: 21, fontFamily: 'NotoSansKR_700Bold' });
    // 총 독서시간: sandSoft 상자, 왼쪽 흰 동그라미(44) 시계 아이콘, 오른쪽 작은 라벨과 큰 medium 시간
    const total = statistics().getByTestId('stats-total');
    expect(StyleSheet.flatten(total.props.style)).toMatchObject({ backgroundColor: colors.surface.sandSoft, flexDirection: 'row' });
    expect(StyleSheet.flatten(within(total).getByTestId('stats-total-icon', hidden).props.style))
        .toMatchObject({ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface.card });
    // 라벨과 시간은 아이콘 오른쪽에 왼쪽 정렬로 위아래 붙고(간격 spacing.xs), 묶음은 상자 세로 가운데다.
    const label = within(total).getByText('총 독서시간');
    expect(StyleSheet.flatten(label.props.style)).toMatchObject({ fontSize: 13, color: colors.text.muted, textAlign: 'left' });
    expect(StyleSheet.flatten(within(total).getByText('1시간 30분').props.style))
        .toMatchObject({ fontSize: 21, fontFamily: 'NotoSansKR_500Medium', textAlign: 'left' });
    expect(StyleSheet.flatten(label.parent?.props.style)).toMatchObject({ gap: 4, justifyContent: 'center', alignItems: 'flex-start' });
    expect(StyleSheet.flatten(total.props.style)).toMatchObject({ alignItems: 'center' });
    // 세 칸: 읽은 일수 / 읽은 책 / 완독 순서, 칸 사이 세로 구분선 2개, 배경 없음
    const items = statistics().getAllByTestId('stats-item');
    expect(items.map(item => item.props.accessibilityLabel)).toEqual(['읽은 일수 3일', '읽은 책 2권', '완독 1권']);
    expect(statistics().getAllByTestId('stats-item-divider', hidden)).toHaveLength(2);
    for (const item of items) {
        const style = StyleSheet.flatten(item.props.style);
        expect(style.backgroundColor).toBeUndefined();
        expect(style).toMatchObject({ flex: 1, alignItems: 'center' });
        expect(StyleSheet.flatten(within(item).getByTestId('stats-item-icon', hidden).props.style))
            .toMatchObject({ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface.chip });
        const [value, name] = within(item).getAllByText(/.+/);
        expect(StyleSheet.flatten(value.props.style)).toMatchObject({ fontSize: 18, fontFamily: 'NotoSansKR_500Medium' });
        expect(StyleSheet.flatten(name.props.style)).toMatchObject({ fontSize: 13, color: colors.text.muted });
    }
    expect(statistics().getByTestId('stats-divider', hidden)).toBeTruthy();
    expect(StyleSheet.flatten(statistics().getByRole('header', { name: '장르별' }).props.style)).toMatchObject({ fontFamily: 'NotoSansKR_500Medium' });
    // 예전 2×2 베이지 칸은 없다.
    expect(StyleSheet.flatten(items[0].parent?.props.style).flexWrap).toBeUndefined();
});

test('FR-06 S-62 소설 1시간, 에세이 30분이면 막대 하나를 2:1로 나눠 칠하고 범례는 소설이 먼저예요', async () => {
    await renderStats('/calendar');
    const [first, second] = genreRows();
    expect(first).toHaveProp('accessibilityLabel', '소설/시, 1시간 0분');
    expect(second).toHaveProp('accessibilityLabel', '에세이, 30분');
    expect(within(first).getByText('소설/시')).toBeOnTheScreen();
    expect(within(first).getByText('1시간 0분')).toBeOnTheScreen();
    expect(statistics().getAllByTestId('genre-bar', hidden)).toHaveLength(1);
    expect(segments().map(segment => StyleSheet.flatten(segment.props.style).flexGrow)).toEqual([3600, 1800]);
});

test('FR-06 S-62 쪽수와 작가별 통계는 표시하지 않아요', async () => {
    await renderStats('/calendar');
    expect(statistics().queryByText(/쪽/, hidden)).toBeNull();
    expect(screen.queryByText('작가별')).toBeNull();
    expect(screen.queryByText('데미안 작가')).toBeNull();
    expect(screen.queryByText('산책 작가')).toBeNull();
    expect(statistics().getByRole('header', { name: '장르별' })).toBeOnTheScreen();
});

test('FR-06 S-62 기록이 없는 달은 숫자가 0(총 독서시간 0분)이고 장르별 자리에만 "이 달에는 독서 기록이 없어요."가 한 번 보여요', async () => {
    await renderStats('/calendar?date=2026-12-01');
    const stats = statistics();
    expect(stats.getByRole('header', { name: '12월 독서 통계' })).toBeOnTheScreen();
    expect(stats.getByLabelText('총 독서시간 0분')).toHaveTextContent(/총 독서시간0분$/);
    expect(stats.queryByText('0초')).toBeNull();
    expect(stats.getByLabelText('완독 0권')).toBeOnTheScreen();
    expect(stats.getByLabelText('읽은 일수 0일')).toBeOnTheScreen();
    expect(stats.getByLabelText('읽은 책 0권')).toBeOnTheScreen();
    expect(stats.getByText('이 달에는 독서 기록이 없어요.')).toBeOnTheScreen();
    expect(screen.getAllByText('이 달에는 독서 기록이 없어요.')).toHaveLength(1);
    expect(stats.queryAllByTestId('genre-legend-item')).toHaveLength(0);
    expect(stats.queryAllByTestId('genre-bar', hidden)).toHaveLength(0);
});

test('FR-06 S-62 삭제한 책의 기록은 요약 숫자와 장르별에 들어가지 않아요', async () => {
    repository.books.list.mockReturnValue([novel, { ...essay, deleted: true }]);
    await renderStats('/calendar');
    const stats = statistics();
    expect(stats.getByLabelText('총 독서시간 1시간 0분')).toBeOnTheScreen();
    expect(stats.getByLabelText('읽은 일수 2일')).toBeOnTheScreen();
    expect(stats.getByLabelText('읽은 책 1권')).toBeOnTheScreen();
    expect(genreRows().map(row => row.props.accessibilityLabel)).toEqual(['소설/시, 1시간 0분']);
});

test('FR-06 S-62 삭제한 책의 기록만 있는 달은 빈 달 안내가 한 번 나오고 숫자는 0이에요', async () => {
    repository.books.list.mockReturnValue([{ ...essay, deleted: true }]);
    repository.sessions.list.mockReturnValue([session('e1', 'essay', '2026-11-10', 1800)]);
    await renderStats('/calendar');
    expect(screen.getAllByText('이 달에는 독서 기록이 없어요.')).toHaveLength(1);
    expect(statistics().getByText('이 달에는 독서 기록이 없어요.')).toBeOnTheScreen();
    expect(statistics().getByLabelText('총 독서시간 0분')).toBeOnTheScreen();
    expect(statistics().getByLabelText('읽은 책 0권')).toBeOnTheScreen();
});

test('FR-06 S-62 요약 숫자와 범례 칸은 각각 한 요소로 읽고 막대는 보조 기술에서 숨겨요', async () => {
    await renderStats('/calendar');
    for (const label of ['총 독서시간 1시간 30분', '완독 1권', '읽은 일수 3일', '읽은 책 2권']) {
        expect(statistics().getByLabelText(label)).toHaveProp('accessible', true);
    }
    for (const row of genreRows()) expect(row).toHaveProp('accessible', true);
    // 막대는 보조 기술 트리에서 빠지고(기본 조회에 안 잡힘), 숨김 요소까지 포함해야 찾을 수 있다.
    expect(screen.queryAllByTestId('genre-bar')).toHaveLength(0);
    const bar = screen.getByTestId('genre-bar', hidden);
    expect(bar).toHaveProp('accessibilityElementsHidden', true);
    expect(bar).toHaveProp('importantForAccessibility', 'no-hide-descendants');
});

test('FR-06 S-62 큰 글자에서도 숫자·라벨이 잘리지 않도록 줄 수와 높이를 고정하지 않아요', async () => {
    await renderStats('/calendar');
    const stats = statistics();
    const nodes = [stats.getByTestId('stats-total'), ...stats.getAllByTestId('stats-item'), ...genreRows()];
    for (const node of nodes) {
        expect(StyleSheet.flatten(node.props.style).height).toBeUndefined();
        // 아이콘 글리프(보조 기술에서 숨김)는 빼고 글자만 확인한다.
        for (const text of within(node).queryAllByText(/.+/)) {
            expect(text.props.numberOfLines).toBeUndefined();
            expect(text.props.allowFontScaling).not.toBe(false);
        }
    }
});

test('FR-06 S-62 막대는 카드 폭·높이 14·양끝 둥근 chip 배경이고 조각과 범례 점은 많이 읽은 순서대로 장르 보조 토큰 색이에요', async () => {
    await renderStats('/calendar');
    const bar = statistics().getByTestId('genre-bar', hidden);
    expect(StyleSheet.flatten(bar.props.style))
        .toMatchObject({ flexDirection: 'row', width: '100%', height: 14, borderRadius: 7, backgroundColor: colors.surface.chip, overflow: 'hidden' });
    const expected = [colors.genre.first, colors.genre.second];
    segments().forEach((segment, index) => {
        // 조각 사이 틈 없이(간격·여백 없음) 아주 작은 값도 최소 4
        const style = StyleSheet.flatten(segment.props.style);
        expect(style).toMatchObject({ backgroundColor: expected[index], minWidth: 4, flexBasis: 0 });
        expect(style.marginLeft ?? style.marginHorizontal ?? style.margin).toBeUndefined();
    });
    expect(StyleSheet.flatten(bar.props.style).gap).toBeUndefined();
    genreRows().forEach((row, index) => {
        expect(StyleSheet.flatten(within(row).getByTestId('genre-dot', hidden).props.style))
            .toMatchObject({ width: 8, height: 8, backgroundColor: expected[index] });
        expect(StyleSheet.flatten(within(row).getByText(/분$/).props.style)).toMatchObject({ color: colors.text.muted });
    });
    // 범례는 행 사이 spacing.sm인 그리드다(2열·1열은 공통 컴포넌트 테스트에서 확인한다).
    expect(StyleSheet.flatten(statistics().getByTestId('genre-legend').props.style)).toMatchObject({ flexWrap: 'wrap', rowGap: 8 });
});

test('FR-06 S-62 장르가 5개를 넘으면 장르 색을 처음부터 반복해요', () => {
    const palette = Object.values(colors.genre);
    expect(palette).toHaveLength(5);
    expect([0, 1, 2, 3, 4, 5, 6].map(genreColor)).toEqual([...palette, palette[0], palette[1]]);
});
