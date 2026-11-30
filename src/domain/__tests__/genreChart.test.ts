import { genreSlices, OTHER_GENRE_LABEL } from '../genreChart';

const genres = (count: number) => Array.from({ length: count }, (_, index) => ({ label: `장르${index + 1}`, weight: 100 - index }));

describe('FR-06 FR-10 S-62 S-80 장르 막대 조각', () => {
    test('FR-06 S-62 장르가 6개 이하면 순서와 값을 그대로 둬요', () => {
        expect(genreSlices(genres(6))).toEqual(genres(6).map(item => ({ ...item, other: false })));
    });

    test('FR-06 S-62 장르가 7개 이상이면 상위 5개와 나머지를 합친 "그 외"로 보여요', () => {
        const slices = genreSlices(genres(8));
        expect(slices.map(slice => slice.label)).toEqual(['장르1', '장르2', '장르3', '장르4', '장르5', OTHER_GENRE_LABEL]);
        expect(slices[5]).toEqual({ label: '그 외', weight: 95 + 94 + 93, other: true });
    });

    test('FR-10 S-80 값이 0 이하인 장르는 빼요', () => {
        expect(genreSlices([{ label: '소설/시', weight: 3 }, { label: '에세이', weight: 0 }])).toEqual([{ label: '소설/시', weight: 3, other: false }]);
        expect(genreSlices([])).toEqual([]);
    });
});
