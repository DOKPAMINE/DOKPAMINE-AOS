import { router, Slot } from 'expo-router';
import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { Alert, StyleSheet, Text } from 'react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import Ranking from '../../../app/ranking';
import Consent from '../../../app/ranking/consent';
import Withdraw from '../../../app/ranking/withdraw';
import Lounge from '../../../app/(tabs)/lounge';
import { feedList, patchMe, weeklyRanking } from '../../api/endpoints';
import { ApiError } from '../../api/errors';
import type { MeResponse, RankingEntry, WeeklyRankingResponse } from '../../api/types';
import { colors, radii, spacing } from '../../theme';
import { rankingKeys } from '../queries';

jest.mock('../../api/endpoints', () => ({ weeklyRanking: jest.fn(), patchMe: jest.fn(), feedList: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { fetch: jest.fn() } }));
// #124 검색창 돋보기(@expo/vector-icons)가 글꼴을 불러오지 않게 한다.
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn() }));

const user: MeResponse = { id: 'reader', username: 'reader_01', nickname: '책산책', rankingOptIn: false };
const entry = (rank: number, me = false): RankingEntry => ({ rank, userId: `reader-${rank}`, nickname: me ? user.nickname : `독서가 ${rank}`, seconds: 18000 - rank * 60, me });
const data: WeeklyRankingResponse = { weekStart: '2026-11-02', participating: true,
    top: Array.from({ length: 30 }, (_, i) => entry(i + 1)),
    around: Array.from({ length: 30 }, (_, i) => entry(i + 31, i === 14)) };
const hidden = { includeHiddenElements: true };
const offlineMessage = '인터넷에 연결되어 있지 않아요. 연결되면 다시 시도해 주세요.';
let client: QueryClient;
const routes = {
    _layout: () => <QueryClientProvider client={client}><Slot /></QueryClientProvider>,
    'ranking/index': Ranking, 'ranking/consent': Consent, 'ranking/withdraw': Withdraw, '(tabs)/lounge': Lounge,
    // AOS#126: 참여·중단 확인 화면은 설정(S-81)으로 돌아간다.
    'settings/index': () => <Text accessibilityRole="header">설정 화면</Text>,
};

beforeEach(() => {
    jest.resetAllMocks();
    client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    onlineManager.setOnline(true);
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true, isInternetReachable: true } as NetInfoState);
    jest.mocked(weeklyRanking).mockResolvedValue(data);
    jest.mocked(feedList).mockResolvedValue([]);
    jest.mocked(patchMe).mockImplementation(async body => ({ ...user, ...body }));
});
afterEach(() => { client.clear(); onlineManager.setOnline(true); });

const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) ?? {};
const settingsHeader = () => screen.findByRole('header', { name: '설정 화면' });
const myBarLabel = '내 순위, 45위, 책산책, 4시간 15분';
async function openFromSettings(route: 'consent' | 'withdraw') {
    await renderRouter(routes, { initialUrl: '/settings' });
    await act(async () => router.push(`/ranking/${route}`));
}

test('FR-15 S-70 S-73 #159 라운지에서 열면 기간 줄·Top 30 세그먼트·시상대·4위부터 행·내 순위 바를 보여 줘요', async () => {
    await renderRouter(routes, { initialUrl: '/lounge' });
    await fireEvent.press(screen.getByRole('button', { name: '독서왕 랭킹' }));
    expect(await screen.findByRole('tab', { name: 'Top 30', selected: true })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: '내 주변', selected: false })).toBeOnTheScreen();
    expect(screen.getByTestId('ranking-tabs')).toHaveProp('accessibilityRole', 'tablist');
    expect(await screen.findByLabelText(myBarLabel)).toBeOnTheScreen();
    expect(screen.getByTestId('ranking-period')).toHaveTextContent('11월 2일 ~ 11월 8일 · 타이머 기록 기준');
    const podium = within(screen.getByTestId('ranking-podium'));
    expect(podium.getByLabelText('1위, 독서가 1, 4시간 59분')).toBeOnTheScreen();
    expect(podium.getByLabelText('3위, 독서가 3, 4시간 57분')).toBeOnTheScreen();
    const rows = within(screen.getByTestId('ranking-rows'));
    expect(rows.getAllByTestId('ranking-row')).toHaveLength(27);
    expect(rows.getByLabelText('4위, 독서가 4, 4시간 56분')).toBeOnTheScreen();
    expect(rows.getByLabelText('30위, 독서가 30, 4시간 30분')).toBeOnTheScreen();
    expect(screen.queryByLabelText('31위, 독서가 31, 4시간 29분')).toBeNull();
    // 긴 설명·표 머리·책갈피는 없어졌다.
    expect(screen.queryByText(/매주 월요일부터/)).toBeNull();
    expect(screen.queryByText('독서 시간', hidden)).toBeNull();
    expect(screen.queryByTestId('ranking-ribbon-notch', hidden)).toBeNull();
    expect(screen.getByRole('button', { name: '뒤로 가기' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '참여 중단' })).toBeNull();
});

test('FR-15 S-73 #159 3명 이상이면 시상대에 2위·1위·3위 순서로 금·은·동 링과 순위 배지를 두고 1위만 왕관과 큰 아바타예요', async () => {
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText(myBarLabel);
    const places = within(screen.getByTestId('ranking-podium')).getAllByLabelText(/위, /);
    expect(places.map(place => place.props.testID)).toEqual(['ranking-podium-silver', 'ranking-podium-gold', 'ranking-podium-bronze']);
    const place = (medal: string) => within(screen.getByTestId(`ranking-podium-${medal}`));
    expect(styleOf(place('gold').getByTestId('ranking-podium-ring', hidden))).toMatchObject({ borderColor: colors.rank.gold });
    expect(styleOf(place('silver').getByTestId('ranking-podium-ring', hidden))).toMatchObject({ borderColor: colors.rank.silver });
    expect(styleOf(place('bronze').getByTestId('ranking-podium-ring', hidden))).toMatchObject({ borderColor: colors.rank.bronze });
    expect(place('gold').getByText('1', hidden)).toBeOnTheScreen();
    expect(place('silver').getByText('2', hidden)).toBeOnTheScreen();
    expect(place('gold').getByText('독서가 1', hidden)).toBeOnTheScreen();
    expect(place('gold').getByText('4시간 59분', hidden)).toBeOnTheScreen();
    expect(screen.getAllByTestId('ranking-crown', hidden)).toHaveLength(1);
    expect(place('gold').getByTestId('ranking-crown', hidden)).toBeTruthy();
    const avatar = (medal: string) => styleOf(place(medal).getByTestId('ranking-podium-avatar', hidden)).width as number;
    expect(avatar('gold')).toBeGreaterThan(avatar('silver'));
    expect(avatar('silver')).toBe(avatar('bronze'));
    const pedestal = (medal: string) => styleOf(place(medal).getByTestId('ranking-pedestal', hidden)).minHeight as number;
    expect(pedestal('gold')).toBeGreaterThan(pedestal('silver'));
    expect(pedestal('silver')).toBeGreaterThan(pedestal('bronze'));
    expect(styleOf(screen.getByTestId('ranking-podium'))).toMatchObject({ backgroundColor: colors.surface.sandSoft });
});

test('FR-15 S-73 #159 받침은 순위별 베이지(1위 sand가 가장 진함)에 네 모서리가 둥글고 1위 74·2위 58·3위 48 높이예요', async () => {
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText(myBarLabel);
    const pedestal = (medal: string) => styleOf(within(screen.getByTestId(`ranking-podium-${medal}`)).getByTestId('ranking-pedestal', hidden));
    expect(pedestal('gold')).toMatchObject({ backgroundColor: colors.brand.sand, minHeight: 74, borderRadius: radii.button });
    expect(pedestal('silver')).toMatchObject({ backgroundColor: colors.rank.standSilver, minHeight: 58, borderRadius: radii.button });
    expect(pedestal('bronze')).toMatchObject({ backgroundColor: colors.rank.standBronze, minHeight: 48, borderRadius: radii.button });
    // 받침 아래와 카드 아래 사이에 spacing.lg 여백이 있다.
    expect(styleOf(screen.getByTestId('ranking-podium'))).toMatchObject({ paddingBottom: spacing.lg });
    // 아바타 안쪽은 흰색(card)이라 금·은·동 링이 또렷하다.
    for (const medal of ['gold', 'silver', 'bronze']) {
        const avatar = within(screen.getByTestId(`ranking-podium-${medal}`)).getByTestId('ranking-podium-avatar', hidden);
        expect(styleOf(avatar)).toMatchObject({ backgroundColor: colors.surface.card });
    }
});

test('FR-15 S-73 #159 2명이면 1·2위만 오르고 3위 빈 자리에 받침·흐린 빈 원·"아직 없어요"를 두며 "3위 비어 있음"으로 읽어요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, top: [entry(1), entry(2)] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByLabelText('1위, 독서가 1, 4시간 59분')).toBeOnTheScreen();
    expect(screen.getByLabelText('2위, 독서가 2, 4시간 58분')).toBeOnTheScreen();
    expect(screen.queryByTestId('ranking-podium-bronze')).toBeNull();
    const empty = screen.getByLabelText('3위 비어 있음');
    expect(empty).toHaveProp('testID', 'ranking-podium-empty');
    expect(within(empty).getByText('아직 없어요', hidden)).toBeOnTheScreen();
    expect(styleOf(within(empty).getByTestId('ranking-pedestal', hidden))).toMatchObject({ backgroundColor: colors.rank.standBronze, minHeight: 48 });
    const circle = within(empty).getByTestId('ranking-podium-empty-avatar', hidden);
    expect(styleOf(circle)).toMatchObject({ borderStyle: 'dashed' });
    expect(within(circle).queryByText(/./, hidden)).toBeNull();
    expect(screen.queryByTestId('ranking-rows')).toBeNull();
});

test('FR-15 S-73 #159 1명이면 2위·3위 자리 모두 "비어 있음"으로 받침을 둬요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, top: [entry(1)] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByLabelText('1위, 독서가 1, 4시간 59분')).toBeOnTheScreen();
    expect(screen.getByLabelText('2위 비어 있음')).toBeOnTheScreen();
    expect(screen.getByLabelText('3위 비어 있음')).toBeOnTheScreen();
    expect(screen.getAllByText('아직 없어요', hidden)).toHaveLength(2);
});

test('FR-15 S-73 #159 시간은 시상대·목록·내 순위 바 모두 1시간 미만은 분만, 0분이면 시간만 보여 줘요', async () => {
    const at = (rank: number, seconds: number, me = false): RankingEntry => ({ ...entry(rank, me), seconds });
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data,
        top: [at(1, 7200), at(2, 3660), at(3, 2400), at(4, 3600), at(5, 1500, true)], around: [] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByLabelText('내 순위, 5위, 책산책, 25분')).toBeOnTheScreen();
    expect(within(screen.getByTestId('ranking-podium-gold')).getByText('2시간', hidden)).toBeOnTheScreen();
    expect(within(screen.getByTestId('ranking-podium-silver')).getByText('1시간 1분', hidden)).toBeOnTheScreen();
    expect(within(screen.getByTestId('ranking-podium-bronze')).getByText('40분', hidden)).toBeOnTheScreen();
    expect(screen.getByLabelText('4위, 독서가 4, 1시간')).toBeOnTheScreen();
    expect(within(screen.getByLabelText('5위, 책산책, 25분, 나')).getByText('25분', hidden)).toBeOnTheScreen();
    expect(within(screen.getByTestId('ranking-my-bar')).getByText('25분', hidden)).toBeOnTheScreen();
    expect(screen.queryByText(/0시간|시간 0분/)).toBeNull();
});

test('FR-15 S-73 #159 0명이면 시상대 없이 기존 빈 안내와 기록 없음 안내를 보여 줘요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, top: [], around: [] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByText('이번 주 순위에 오른 독자가 아직 없어요.')).toBeOnTheScreen();
    expect(screen.queryByTestId('ranking-podium')).toBeNull();
    expect(screen.queryByTestId('ranking-my-bar')).toBeNull();
    expect(screen.getByText('이번 주 집계된 타이머 독서 시간이 생기면 내 순위를 볼 수 있어요.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /설정에서 참여/ })).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: '내 주변' }));
    expect(screen.getByText('이번 주 집계된 타이머 독서 시간이 생기면 내 주변 순위를 볼 수 있어요.')).toBeOnTheScreen();
});

test('FR-15 S-73 #159 내 순위 바는 목록 스크롤 밖 아래에 고정된 espresso 바이고 순위·시간은 camel 글자예요', async () => {
    await renderRouter(routes, { initialUrl: '/ranking' });
    const bar = await screen.findByLabelText(myBarLabel);
    expect(bar).toHaveProp('testID', 'ranking-my-bar');
    expect(styleOf(bar)).toMatchObject({ backgroundColor: colors.brand.espresso });
    expect(within(screen.getByTestId('ranking-scroll')).queryByTestId('ranking-my-bar')).toBeNull();
    expect(styleOf(within(bar).getByText('45', hidden))).toMatchObject({ color: colors.brand.camel });
    expect(styleOf(within(bar).getByText('4시간 15분', hidden))).toMatchObject({ color: colors.brand.camel });
    expect(styleOf(within(bar).getByText('책산책', hidden))).toMatchObject({ color: colors.surface.card });
    expect(styleOf(within(bar).getByText('내 순위', hidden))).toMatchObject({ color: colors.brand.sand });
    // 목록 맨 아래가 바에 붙지 않도록 스크롤 내용에 아래 여백이 있다.
    expect(StyleSheet.flatten(screen.getByTestId('ranking-scroll').props.contentContainerStyle).paddingBottom).toBeGreaterThan(0);
    // 고정 바는 "내 순위"로 시작하므로 끝에 "나"를 다시 붙이지 않는다.
    expect(screen.queryByLabelText(/^내 순위, .*, 나$/)).toBeNull();
});

test('FR-15 S-73 #159 세그먼트로 내 주변을 고르면 시상대 없이 같은 행 목록을 보여 주고 내 행은 연한 배경과 "나" 칩이에요', async () => {
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText(myBarLabel);
    const top = screen.getByRole('tab', { name: 'Top 30' });
    expect(styleOf(top)).toMatchObject({ backgroundColor: colors.brand.espresso });
    expect(styleOf(within(top).getByText('Top 30'))).toMatchObject({ color: colors.brand.camel });
    expect(styleOf(screen.getByTestId('ranking-tabs'))).toMatchObject({ backgroundColor: colors.surface.chip });
    await fireEvent.press(screen.getByRole('tab', { name: '내 주변' }));
    expect(screen.getByRole('tab', { name: '내 주변', selected: true })).toBeOnTheScreen();
    expect(screen.getByRole('tab', { name: 'Top 30', selected: false })).toBeOnTheScreen();
    expect(styleOf(screen.getByRole('tab', { name: 'Top 30' })).backgroundColor).toBeUndefined();
    expect(screen.queryByTestId('ranking-podium')).toBeNull();
    expect(screen.getAllByTestId('ranking-row')).toHaveLength(30);
    expect(screen.queryByLabelText('1위, 독서가 1, 4시간 59분')).toBeNull();
    const mine = screen.getByLabelText('45위, 책산책, 4시간 15분, 나');
    expect(styleOf(mine)).toMatchObject({ backgroundColor: colors.surface.sandSoft });
    expect(within(mine).getByText('나', hidden)).toBeOnTheScreen();
    expect(styleOf(screen.getByLabelText('44위, 독서가 44, 4시간 16분')).backgroundColor).toBeUndefined();
    await fireEvent.press(screen.getByRole('tab', { name: 'Top 30' }));
    expect(screen.getByTestId('ranking-podium')).toBeOnTheScreen();
});

/** 내 행: 닉네임 바로 오른쪽에 "나" 칩, 모든 칸 세로 가운데, 아바타 안쪽은 흰색. 다른 행 아바타는 그대로다. */
const expectMineRow = (mineLabel: string, otherLabel: string) => {
    const mine = screen.getByLabelText(mineLabel);
    expect(styleOf(mine)).toMatchObject({ alignItems: 'center', backgroundColor: colors.surface.sandSoft });
    const name = within(mine).getByTestId('ranking-row-name', hidden);
    expect(styleOf(name)).toMatchObject({ flexDirection: 'row', alignItems: 'center' });
    expect(styleOf(name).gap).toBeGreaterThanOrEqual(spacing.xs);
    expect(styleOf(name).gap).toBeLessThanOrEqual(spacing.sm);
    // 묶음 안 순서: 닉네임 → 칩
    const [nickname, chipBox] = ([] as { props: { testID?: string } }[]).concat(name.props.children).filter(Boolean);
    expect(nickname.props.testID).toBeUndefined();
    expect(chipBox.props.testID).toBe('ranking-mine-chip-box');
    expect(within(name).getByText('나', hidden)).toBeOnTheScreen();
    // 강조 배경 위 "나" 칩은 흰 바탕에 muted 글자다.
    expect(styleOf(within(name).getByTestId('ranking-mine-chip', hidden))).toMatchObject({ backgroundColor: colors.surface.card, color: colors.text.muted });
    expect(styleOf(within(mine).getByTestId('ranking-row-avatar', hidden))).toMatchObject({ backgroundColor: colors.surface.card });
    const other = screen.getByLabelText(otherLabel);
    expect(styleOf(within(other).getByTestId('ranking-row-avatar', hidden))).toMatchObject({ backgroundColor: colors.surface.chip });
    expect(within(other).queryByTestId('ranking-mine-chip', hidden)).toBeNull();
};

test('FR-15 S-73 #159 내 주변 내 행은 "나" 칩이 닉네임 바로 오른쪽에 세로 가운데로 붙고 아바타 안쪽이 흰색이에요', async () => {
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText(myBarLabel);
    await fireEvent.press(screen.getByRole('tab', { name: '내 주변' }));
    expectMineRow('45위, 책산책, 4시간 15분, 나', '44위, 독서가 44, 4시간 16분');
});

test('FR-15 S-73 #159 Top 30 4위 이하 내 행도 같은 칩 위치와 흰 아바타 규칙이에요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, top: Array.from({ length: 30 }, (_, i) => entry(i + 1, i === 6)), around: [] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText('내 순위, 7위, 책산책, 4시간 53분');
    expectMineRow('7위, 책산책, 4시간 53분, 나', '8위, 독서가 8, 4시간 52분');
});

test('FR-15 S-73 #159 내가 2위이면 시상대 은 자리에 오르고 내 주변은 시상대 없는 Top 30 행이에요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, top: Array.from({ length: 30 }, (_, i) => entry(i + 1, i === 1)), around: [] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByLabelText('내 순위, 2위, 책산책, 4시간 58분')).toBeOnTheScreen();
    expect(screen.getByTestId('ranking-podium-silver')).toHaveProp('accessibilityLabel', '2위, 책산책, 4시간 58분, 나');
    await fireEvent.press(screen.getByRole('tab', { name: '내 주변' }));
    expect(screen.getByLabelText('1위, 독서가 1, 4시간 59분')).toHaveProp('testID', 'ranking-row');
    expect(screen.getByLabelText('2위, 책산책, 4시간 58분, 나')).toHaveProp('testID', 'ranking-row');
    expect(screen.getByLabelText('30위, 독서가 30, 4시간 30분')).toBeOnTheScreen();
});

test('FR-15 S-73 #159 참여를 꺼 두었으면 내 순위 바 대신 기존 안내를 보여 주고 누르면 설정으로 가요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, participating: false, around: [] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    const notice = await screen.findByRole('button', { name: '아직 랭킹에 참여하지 않았어요. 눌러서 설정에서 참여할 수 있어요.' });
    expect(screen.queryByTestId('ranking-my-bar')).toBeNull();
    await fireEvent.press(notice);
    expect(await settingsHeader()).toBeOnTheScreen();
    expect(screen).toHavePathname('/settings');
});

test('FR-15 S-73 AOS#126 참여하지 않았으면 내 주변 탭 참여 안내도 누르면 설정으로 가요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, participating: false, around: [] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText('1위, 독서가 1, 4시간 59분');
    await fireEvent.press(screen.getByRole('tab', { name: '내 주변' }));
    await fireEvent.press(screen.getByRole('button', { name: '마이 > 설정에서 랭킹에 참여하면 내 주변 순위를 볼 수 있어요.' }));
    expect(await settingsHeader()).toBeOnTheScreen();
    expect(screen).toHavePathname('/settings');
});

test('FR-15 S-73 #159 정보 아이콘(44dp)을 누르면 집계 기준을 Alert로 알려 줘요', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderRouter(routes, { initialUrl: '/ranking' });
    await screen.findByLabelText(myBarLabel);
    const info = screen.getByRole('button', { name: '랭킹 집계 기준' });
    expect(styleOf(info)).toMatchObject({ minWidth: 44, minHeight: 44 });
    await fireEvent.press(info);
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message] = alert.mock.calls[0];
    expect(title).toBe('랭킹 집계 기준');
    for (const part of ['하루 최대 180분', '수동 기록은 제외', '동점이면 먼저 달성한 분이 앞서요', '한국 시간']) expect(message).toContain(part);
    alert.mockRestore();
});

/** 바깥 View 하나만 라벨로 읽고, 안쪽 자식은 iOS·Android 모두 스크린리더에서 숨긴다. */
const expectReadOnce = (node: { props: Record<string, unknown> }) => {
    expect(node.props).toMatchObject({ accessible: true });
    expect(node.props.importantForAccessibility).toBeUndefined();
    const children = ([] as ({ props: Record<string, unknown> } | false | null | undefined)[]).concat(node.props.children as never).filter(Boolean);
    expect(children.length).toBeGreaterThan(0);
    // 공통 Avatar는 스스로 스크린리더에서 숨는다(Avatar 테스트에서 확인).
    for (const child of (children as { props: Record<string, unknown> }[]).filter(item => !String(item.props.testID ?? '').endsWith('avatar'))) {
        expect(child.props).toMatchObject({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    }
};

test('FR-15 S-73 #159 리뷰 시상대 자리·빈 자리·목록 행·내 순위 바는 바깥 라벨 하나만 읽고 안쪽 글자는 숨겨요', async () => {
    jest.mocked(weeklyRanking).mockResolvedValue({ ...data, top: [entry(1), entry(2)] });
    await renderRouter(routes, { initialUrl: '/ranking' });
    expectReadOnce(await screen.findByLabelText('1위, 독서가 1, 4시간 59분'));
    expectReadOnce(screen.getByLabelText('3위 비어 있음'));
    expectReadOnce(screen.getByLabelText(myBarLabel));
    // 안쪽 닉네임·시간·"아직 없어요"는 기본 조회(스크린리더가 보는 트리)에 나오지 않는다.
    expect(screen.queryByText('독서가 1')).toBeNull();
    expect(screen.queryByText('아직 없어요')).toBeNull();
    expect(screen.queryByText('책산책')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: '내 주변' }));
    expectReadOnce(screen.getByLabelText('45위, 책산책, 4시간 15분, 나'));
    expectReadOnce(screen.getByLabelText('44위, 독서가 44, 4시간 16분'));
    expect(screen.queryByText('독서가 44')).toBeNull();
});

test('FR-15 S-73 AOS#126 오류 안내와 다시 시도 버튼도 목록 스크롤 안에 있어 가려지지 않아요', async () => {
    jest.mocked(weeklyRanking).mockRejectedValueOnce(new ApiError('http', 'FAIL', '순위를 불러오지 못했어요.', 500));
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByRole('alert')).toHaveTextContent('순위를 불러오지 못했어요.');
    expect(within(screen.getByTestId('ranking-scroll')).getByRole('button', { name: '다시 시도해 주세요' })).toBeOnTheScreen();
    expect(screen.getByTestId('ranking-period')).toHaveTextContent('타이머 기록 기준');
});

test('FR-15 S-74 AOS#126 설정에서 연 동의 화면은 동의 후 설정으로 돌아가고 순위 캐시를 비워요', async () => {
    client.setQueryData(rankingKeys.weekly, { ...data, participating: false, around: [] });
    await openFromSettings('consent');
    expect(screen.getByText(/참여하시면 닉네임·순위·독서 시간이/)).toBeOnTheScreen();
    expect(patchMe).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: '동의하고 참여하기' }));
    expect(await settingsHeader()).toBeOnTheScreen();
    expect(patchMe).toHaveBeenCalledWith({ rankingOptIn: true });
    expect(client.getQueryData(rankingKeys.weekly)).toBeUndefined();
});

test('FR-15 S-75 AOS#126 설정에서 연 중단 확인은 중단 후 설정으로 돌아가요', async () => {
    await openFromSettings('withdraw');
    expect(screen.getByRole('header', { name: '랭킹 참여를 중단할까요?' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '참여 중단하기' }));
    expect(await settingsHeader()).toBeOnTheScreen();
    expect(patchMe).toHaveBeenCalledWith({ rankingOptIn: false });
});

test.each(['consent', 'withdraw'] as const)('FR-15 S-74 S-75 %s에서 설정으로 돌아가면 참여를 변경하지 않아요', async route => {
    await openFromSettings(route);
    await fireEvent.press(screen.getByRole('button', { name: '설정으로 돌아가기' }));
    expect(await settingsHeader()).toBeOnTheScreen();
    expect(patchMe).not.toHaveBeenCalled();
});

test.each([false, 'timeout'])('NFR-06 S-73 연결 상태=%s이면 1초 안에 요청 없이 오프라인 안내해요', async state => {
    onlineManager.setOnline(false);
    if (state === 'timeout') jest.mocked(NetInfo.fetch).mockImplementation(() => new Promise(() => {}));
    else jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByText(offlineMessage, {}, { timeout: 900 })).toBeOnTheScreen();
    expect(weeklyRanking).not.toHaveBeenCalled();
    jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: true } as NetInfoState);
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(await screen.findByLabelText('내 순위, 45위, 책산책, 4시간 15분')).toBeOnTheScreen();
});

test.each([{ route: 'consent', label: '동의하고 참여하기' }, { route: 'withdraw', label: '참여 중단하기' }])(
    'NFR-06 S-74 S-75 $route 오프라인 참여 변경은 요청하지 않아요', async ({ route, label }) => {
        await renderRouter(routes, { initialUrl: `/ranking/${route}` });
        jest.mocked(NetInfo.fetch).mockResolvedValue({ isConnected: false } as NetInfoState);
        onlineManager.setOnline(false);
        await fireEvent.press(screen.getByRole('button', { name: label }));
        expect(await screen.findByText(offlineMessage)).toBeOnTheScreen();
        expect(patchMe).not.toHaveBeenCalled();
    },
);

test('FR-15 S-74 요청 중 연속 탭을 막고 실패를 알린 뒤 다시 참여할 수 있어요', async () => {
    let reject!: (error: Error) => void;
    jest.mocked(patchMe).mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    await openFromSettings('consent');
    const button = screen.getByRole('button', { name: '동의하고 참여하기' });
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(patchMe).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('button', { name: '반영 중이에요' })).toBeDisabled();
    await act(async () => reject(new ApiError('http', 'FAIL', '참여를 변경하지 못했어요.', 500)));
    expect(await screen.findByRole('alert')).toHaveTextContent('참여를 변경하지 못했어요.');
    await fireEvent.press(screen.getByRole('button', { name: '동의하고 참여하기' }));
    expect(await settingsHeader()).toBeOnTheScreen();
    expect(patchMe).toHaveBeenCalledTimes(2);
});

test('FR-15 S-73 조회 오류 후 재시도하면 순위를 다시 표시해요', async () => {
    jest.mocked(weeklyRanking).mockRejectedValueOnce(new ApiError('http', 'FAIL', '순위를 불러오지 못했어요.', 500));
    await renderRouter(routes, { initialUrl: '/ranking' });
    expect(await screen.findByRole('alert')).toHaveTextContent('순위를 불러오지 못했어요.');
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(await screen.findByLabelText('내 순위, 45위, 책산책, 4시간 15분')).toBeOnTheScreen();
});

test('FR-15 S-74 계정 전환 후 도착한 응답은 새 계정 순위 캐시를 초기화하지 않아요', async () => {
    let resolve!: (value: MeResponse) => void;
    jest.mocked(patchMe).mockImplementation(() => new Promise(done => { resolve = done; }));
    await renderRouter(routes, { initialUrl: '/ranking/consent' });
    await fireEvent.press(screen.getByRole('button', { name: '동의하고 참여하기' }));
    await waitFor(() => expect(patchMe).toHaveBeenCalledTimes(1));
    await act(async () => {
        client.clear();
        client.setQueryData(rankingKeys.weekly, { ...data, participating: false, around: [] });
        resolve({ ...user, rankingOptIn: true });
    });
    expect(client.getQueryData(rankingKeys.weekly)).toMatchObject({ participating: false });
    expect(weeklyRanking).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: '랭킹 참여 동의' })).toBeOnTheScreen();
});
