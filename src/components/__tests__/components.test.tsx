import { fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { PrimaryButton, SecondaryButton } from '../Button';
import { Card } from '../Card';
import { ProgressBar } from '../ProgressBar';
import { Screen } from '../Screen';
import { StateView } from '../StateView';
import { colors, sizes, spacing } from '../../theme';

// #134: 뒤로 버튼 아이콘 글꼴을 테스트에서 불러오지 않는다(다른 화면 테스트와 같은 방식).
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), isLoaded: () => true, loadAsync: jest.fn(), useFonts: () => [true, null] }));

test('FR-03 · S-31 진행 막대는 문구를 접근성에 한 번만 전달하고 퍼센트를 표시하지 않아요', async () => {
    await render(<ProgressBar currentPage={84} totalPages={240} />);
    await fireEvent(screen.getByRole('progressbar'), 'layout', { nativeEvent: { layout: { width: 300 } } });

    const progressBars = screen.getAllByRole('progressbar');
    expect(progressBars).toHaveLength(1);
    expect(progressBars[0]).toHaveAccessibilityValue({ text: '84 / 240쪽' });
    expect(screen.queryByText('84 / 240쪽')).toBeNull();
    expect(screen.getAllByText('84 / 240쪽', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.queryByText(/%/, { includeHiddenElements: true })).toBeNull();
});

test.each([
    ['loading', '잠시만 기다려 주세요. 불러오고 있어요.'],
    ['empty', '아직 기록이 없어요. 독서 기록을 남겨 주세요.'],
    ['error', '불러오지 못했어요. 다시 시도해 주세요.'],
    ['offline', '인터넷에 연결되어 있지 않아요. 연결되면 다시 시도해 주세요.'],
] as const)('NFR-06 · S-10 %s 상태에서 한국어 안내를 보여 줘요', async (kind, message) => {
    await render(<StateView kind={kind} />);
    expect(screen.getByText(message)).toBeOnTheScreen();
});

test('NFR-06 · S-10 오류 안내에서 다시 시도할 수 있어요', async () => {
    const onRetry = jest.fn();
    await render(<StateView kind="error" onRetry={onRetry} />);
    await fireEvent.press(screen.getByRole('button', { name: '다시 시도해 주세요' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
});

test('NFR-07 · S-10 공통 버튼은 최소 44 크기이며 비활성 상태에서는 실행되지 않아요', async () => {
    const onPress = jest.fn();
    await render(<><PrimaryButton label="확인해 주세요" onPress={onPress} /><SecondaryButton label="기다려 주세요" onPress={onPress} disabled /></>);
    const primary = screen.getByRole('button', { name: '확인해 주세요' });
    const secondary = screen.getByRole('button', { name: '기다려 주세요' });
    expect(primary).toHaveStyle({ minHeight: 52, minWidth: 44 });
    expect(secondary).toHaveStyle({ minHeight: 52, minWidth: 44 });
    expect(secondary).toBeDisabled();
    await fireEvent.press(secondary);
    expect(onPress).not.toHaveBeenCalled();
    await fireEvent.press(primary);
    expect(onPress).toHaveBeenCalledTimes(1);
});

test('NFR-07 · S-73 AOS#126 스크롤 없는 화면만 아래쪽 안전 영역을 비워 하단 버튼 바에 가리지 않아요', async () => {
    // #177 맨 바깥은 탭 미니 바 여백용 칸이고, 안전 영역은 그 바로 안쪽이다.
    const edgesOf = () => (screen.toJSON() as { children: { props: { edges?: unknown } }[] }).children[0].props.edges;
    const view = await render(<Screen title="고정 화면" scroll={false} />);
    expect(edgesOf()).toMatchObject({ top: 'additive', left: 'additive', right: 'additive', bottom: 'additive' });
    // 스크롤 화면은 기존과 같이 아래쪽을 비우지 않는다.
    await view.rerender(<Screen title="스크롤 화면" />);
    expect(edgesOf()).toMatchObject({ top: 'additive', left: 'additive', right: 'additive', bottom: 'off' });
});

test('#138 제목 줄은 위쪽 안전 영역 바로 아래 spacing.md만 띄우고 좌우·아래 여백은 그대로예요', async () => {
    const expected = { paddingTop: spacing.md, paddingHorizontal: spacing.xl, paddingBottom: spacing.xl, gap: spacing.lg };
    const view = await render(<Screen title="마이" />);
    // 스크롤 화면은 제목 줄을 감싼 스크롤 영역의 contentContainerStyle에 여백이 있다.
    let node = screen.getByTestId('screen-header').parent;
    while (node && !node.props.contentContainerStyle) node = node.parent;
    expect(StyleSheet.flatten(node?.props.contentContainerStyle as ViewStyle)).toMatchObject(expected);
    await view.rerender(<Screen title="고정 화면" scroll={false} />);
    expect(StyleSheet.flatten(screen.getByTestId('screen-header').parent?.props.style as ViewStyle)).toMatchObject(expected);
});

test('NFR-07 · #138 제목 줄 높이는 back·action 유무와 관계없이 44dp로 같고 제목은 세로 가운데이며 버튼은 44dp 이상이에요', async () => {
    const headerStyle = (): ViewStyle => StyleSheet.flatten(screen.getByTestId('screen-header').props.style as ViewStyle) ?? {};
    const action = <Pressable accessibilityRole="button" accessibilityLabel="설정" style={{ minHeight: 44, minWidth: 44 }} />;
    const view = await render(<Screen title="홈" />);
    const plain = headerStyle();
    expect(plain).toMatchObject({ height: sizes.minTouch, alignItems: 'center' });
    // 제목 줄과 첫 내용 사이는 content gap(spacing.lg)만 두고 제목 줄 아래 여백을 더하지 않는다.
    expect(plain.marginBottom).toBeUndefined();

    await view.rerender(<Screen title="마이" action={action} />);
    expect(headerStyle().height).toBe(plain.height);
    expect(headerStyle().alignItems).toBe('center');

    await view.rerender(<Screen title="설정" back={jest.fn()} />);
    expect(headerStyle().height).toBe(plain.height);
    expect(headerStyle().alignItems).toBe('center');
    expect(screen.getByRole('button', { name: '뒤로 가기' })).toHaveStyle({ minHeight: 44, minWidth: 44 });
});

test('NFR-07 · S-81 #134 #140 back을 주면 제목 왼쪽에 글자 없이 < 아이콘만 있는 44dp 이상 "뒤로 가기" 버튼이 생기고 주지 않으면 버튼이 없어요', async () => {
    const onPress = jest.fn();
    const view = await render(<Screen title="설정" back={onPress} />);
    const back = screen.getByRole('button', { name: '뒤로 가기' });
    expect(back).toHaveStyle({ minHeight: 44, minWidth: 44 });
    expect(screen.queryByText(/돌아가기|뒤로/)).toBeNull();
    expect(screen.getByRole('header', { name: '설정' })).toBeOnTheScreen();
    await fireEvent.press(back);
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.rerender(<Screen title="설정" />);
    expect(screen.queryByRole('button')).toBeNull();
});

test('NFR-07 #140 backDisabled면 뒤로 가기 버튼을 눌러도 동작하지 않고 비활성 상태를 보조 기술에 전해요', async () => {
    const onPress = jest.fn();
    const view = await render(<Screen title="책 정보 확인" back={onPress} backDisabled />);
    const back = screen.getByRole('button', { name: '뒤로 가기' });
    expect(back).toBeDisabled();
    await fireEvent.press(back);
    expect(onPress).not.toHaveBeenCalled();
    await view.rerender(<Screen title="책 정보 확인" back={onPress} />);
    expect(screen.getByRole('button', { name: '뒤로 가기' })).toBeEnabled();
});

test('#140 back이 있으면 제목 줄을 스크롤 밖 paper 바에 고정하고 내용이 바 밑으로 지나갈 때만 아래 선을 보여요', async () => {
    const barStyle = (): ViewStyle => StyleSheet.flatten(screen.getByTestId('screen-bar').props.style as ViewStyle) ?? {};
    const view = await render(<Screen title="감상 모음" back={jest.fn()}><Text>내용</Text></Screen>);
    // 제목 줄은 스크롤 영역 안에 있지 않다.
    let node = screen.getByTestId('screen-header').parent;
    while (node && !node.props.contentContainerStyle) node = node.parent;
    expect(node).toBeNull();
    expect(barStyle()).toMatchObject({ backgroundColor: colors.surface.paper, borderBottomColor: colors.surface.paper });
    // 스크롤 이벤트는 내용에서 가장 가까운 onScroll(스크롤 영역)으로 올라간다.
    const scroll = screen.getByText('내용');
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 40 } } });
    expect(barStyle().borderBottomColor).toBe(colors.line.border);
    await fireEvent.scroll(scroll, { nativeEvent: { contentOffset: { y: 0 } } });
    expect(barStyle().borderBottomColor).toBe(colors.surface.paper);

    // back이 없는 탭 화면은 제목 줄이 내용과 함께 스크롤된다.
    await view.rerender(<Screen title="홈"><Text>내용</Text></Screen>);
    expect(screen.queryByTestId('screen-bar')).toBeNull();
    node = screen.getByTestId('screen-header').parent;
    while (node && !node.props.contentContainerStyle) node = node.parent;
    expect(node).not.toBeNull();
});

test('NFR-07 · S-81 #134 Card compact는 위아래 여백을 spacing.xs로 줄이고 줄 사이 간격을 없애며 주지 않으면 기존 카드와 같아요', async () => {
    const styleOf = () => StyleSheet.flatten(screen.root?.props.style as ViewStyle);
    const view = await render(<Card compact />);
    expect(styleOf()).toMatchObject({ paddingVertical: spacing.xs, padding: spacing.lg, gap: 0 });
    await view.rerender(<Card />);
    expect(styleOf()).toMatchObject({ padding: spacing.lg, gap: spacing.md });
    expect(styleOf()).not.toHaveProperty('paddingVertical');
});
