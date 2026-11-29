import { tabBarFrame } from '../tabBarLayout';

describe('tabBarFrame', () => {
    test('#138 탭 바는 아이콘·글자 영역에 아래쪽 안전 영역만 더해요', () => {
        expect(tabBarFrame(52, 34, 4)).toEqual({ height: 86, paddingBottom: 34 });
    });

    test('#138 아래쪽 안전 영역이 0인 기기는 최소 여백만 둬요', () => {
        expect(tabBarFrame(52, 0, 4)).toEqual({ height: 56, paddingBottom: 4 });
    });

    test('#138 아래쪽 안전 영역이 최소 여백과 같으면 그 값만 둬요', () => {
        expect(tabBarFrame(52, 4, 4)).toEqual({ height: 56, paddingBottom: 4 });
    });
});
