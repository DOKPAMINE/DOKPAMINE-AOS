import { act, render, screen, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

import { GenreChart, genreColor } from '../GenreChart';
import { colors } from '../../theme';

const hidden = { includeHiddenElements: true };
const window = Dimensions.get('window');
const genres = ['소설/시', '에세이', '인문', '자기계발', '경제', '과학', '기타'];

async function renderAt(fontScale: number, count = 2) {
    await act(async () => { Dimensions.set({ window: { ...window, fontScale } }); });
    await render(<GenreChart items={genres.slice(0, count).map((label, index) => ({ label, weight: 70 - index * 10 }))} formatValue={value => `${value}권`} />);
}
afterEach(async () => {
    await act(async () => { Dimensions.set({ window }); });
});

test('FR-06 FR-10 S-62 S-80 장르가 7개 이상이면 상위 5개와 "그 외"(sand 색)를 막대와 범례에 보여요', async () => {
    await renderAt(1, 7);
    const items = screen.getAllByTestId('genre-legend-item');
    expect(items.map(item => item.props.accessibilityLabel)).toEqual([
        '소설/시, 70권', '에세이, 60권', '인문, 50권', '자기계발, 40권', '경제, 30권', '그 외, 30권',
    ]);
    const segmentColors = screen.getAllByTestId('genre-segment', hidden).map(segment => StyleSheet.flatten(segment.props.style).backgroundColor);
    expect(segmentColors).toEqual([0, 1, 2, 3, 4].map(genreColor).concat(colors.brand.sand));
});

test('FR-06 FR-10 S-62 S-80 장르가 6개면 합치지 않고 6번째는 첫 색을 반복해요', async () => {
    await renderAt(1, 6);
    expect(screen.getAllByTestId('genre-legend-item')).toHaveLength(6);
    expect(StyleSheet.flatten(screen.getAllByTestId('genre-segment', hidden)[5].props.style).backgroundColor).toBe(colors.genre.first);
});

test('FR-06 FR-10 S-62 S-80 기본 글자에서는 범례가 2열이고 글자를 크게 하면 1열이며 줄 수를 고정하지 않아요', async () => {
    await renderAt(1);
    screen.getAllByTestId('genre-legend-item').forEach(item => expect(StyleSheet.flatten(item.props.style)).toMatchObject({ width: '50%' }));
    await screen.unmount();
    await renderAt(1.5);
    for (const item of screen.getAllByTestId('genre-legend-item')) {
        expect(StyleSheet.flatten(item.props.style)).toMatchObject({ width: '100%' });
        expect(StyleSheet.flatten(item.props.style).height).toBeUndefined();
        for (const text of within(item).getAllByText(/.+/)) expect(text.props.numberOfLines).toBeUndefined();
    }
});
