import { act, render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { Avatar } from '../Avatar';
import { colors } from '../../theme';

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const styleOf = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) ?? {};
afterEach(async () => {
    await act(async () => { Dimensions.set({ window }); });
});

test('#156 S-70 S-71 아바타는 지름 32dp chip 바탕 원 안에 닉네임 첫 글자(medium, muted)를 보여 주고 스크린리더는 읽지 않아요', async () => {
    await act(async () => { Dimensions.set({ window: { ...window, fontScale: 1 } }); });
    await render(<Avatar name="독자" />);
    const circle = screen.getByTestId('avatar', hidden);
    expect(styleOf(circle)).toMatchObject({ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface.chip });
    expect(circle.props).toMatchObject({ accessible: false, accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
    const initial = screen.getByTestId('avatar-initial', hidden);
    expect(initial).toHaveTextContent('독');
    expect(styleOf(initial)).toMatchObject({ fontFamily: 'NotoSansKR_500Medium', color: colors.text.muted });
    expect(screen.queryByText('독')).toBeNull();
});

test('#156 큰 글씨 설정에서는 아바타도 함께 커져 첫 글자가 잘리지 않아요', async () => {
    await act(async () => { Dimensions.set({ window: { ...window, fontScale: 2 } }); });
    await render(<Avatar name="독자" />);
    expect(styleOf(screen.getByTestId('avatar', hidden))).toMatchObject({ width: 64, height: 64, borderRadius: 32 });
    expect(screen.getByTestId('avatar-initial', hidden).props.allowFontScaling).not.toBe(false);
});
